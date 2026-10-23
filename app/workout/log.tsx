import React, { useEffect, useState } from 'react';
import { View, Text, Alert, ActivityIndicator, Platform } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Pencil, Plus, Sparkles } from 'lucide-react-native';
import { api, ApiError, extractErrorMessage, type WorkoutSessionPayload } from '../../src/api/client';
import { Button, Card, ConfirmModal, DateNavigator, Input, PressableScale, SheetScreen, useToast } from '../../src/components/ui';
import { makeStyles, radius, spacing, useTheme } from '../../src/theme';
import {
  formatRelativeDay,
  formatVolume,
  getDateProgramDayNumber,
  isValidDateKey,
  parseDateKey,
  parseNumberInput,
  shiftDateKey,
  toDateKey,
} from '../../src/lib/format';
import { invalidateTrackingData } from '../../src/lib/queries';
import { haptics } from '../../src/lib/haptics';
import {
  clearWorkoutDraft,
  clearWorkoutEditDraft,
  createIdempotencyKey,
  draftHasContent,
  exerciseFromRoutine,
  exercisesFromSession,
  formatDraftAge,
  isCardioExercise,
  loadWorkoutDraft,
  loadWorkoutEditDraft,
  newCardioSet,
  newSet,
  nextKey,
  saveWorkoutDraft,
  saveWorkoutEditDraft,
  type DraftExercise,
  type WorkoutDraft,
  type WorkoutEditDraft,
} from '../../src/features/workout/draft';
import { CardioLogModal } from '../../src/features/workout/CardioLogModal';
import { cardioProfileFromUser, estimateDraftSetCalories } from '../../src/features/workout/cardioCalories';
import { useAuth } from '../../src/providers/auth';
import { ExerciseCard } from '../../src/features/workout/ExerciseCard';
import { ExercisePicker } from '../../src/features/workout/ExercisePicker';
import { RoutinePicker } from '../../src/features/workout/RoutinePicker';
import { RestTimerBar, formatClock, useNow, useRestTimer } from '../../src/features/workout/RestTimer';
import { PrCelebrationModal, type PrCelebrationData } from '../../src/components/progress/PrCelebrationModal';
import { enqueueOperation } from '../../src/lib/offlineQueue';
import type { WorkoutSession } from '../../src/types';

function isTransientApiError(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 0 || err.status === 408 || err.status >= 500);
}

const loggedReps = (reps: string) => (parseNumberInput(reps) ?? 0) > 0;

export default function LogWorkoutScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();
  const cardioProfile = cardioProfileFromUser(user?.profile);
  const params = useLocalSearchParams<{
    plan?: string;
    date?: string;
    edit?: string;
    resume?: string;
    routineId?: string;
    planDay?: string;
    dayNumber?: string;
  }>();
  const editId = params.edit || null;
  const usePlan = params.plan === '1' && !editId;
  const todayKey = toDateKey(new Date());

  // A saved, unfinished workout is read synchronously so the form can start from it.
  const [savedDraft] = useState(() => (editId ? null : loadWorkoutDraft()));
  const hasDraft = !!savedDraft && draftHasContent(savedDraft);
  const resumeNow = hasDraft && params.resume === '1';
  const initial = resumeNow ? savedDraft : null;

  const [date, setDate] = useState(() => initial?.date ?? (isValidDateKey(params.date) ? params.date : todayKey));
  const [title, setTitle] = useState(initial?.title ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [duration, setDuration] = useState(initial?.duration ?? '45');
  const [live, setLive] = useState(initial?.live ?? (!editId && (params.date ? params.date === todayKey : true)));
  const [startedAt, setStartedAt] = useState(() => initial?.startedAt ?? Date.now());
  const [routineId, setRoutineId] = useState<string | null>(initial?.routineId ?? params.routineId ?? null);
  const [exercises, setExercises] = useState<DraftExercise[]>(initial?.exercises ?? []);
  // Stable for the lifetime of this draft (including across an app kill, since it's
  // persisted with it) so a retried "finish workout" submission is recognized as the
  // same attempt instead of creating a duplicate session.
  const [idempotencyKey, setIdempotencyKey] = useState(() => initial?.idempotencyKey ?? createIdempotencyKey());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [routinePickerOpen, setRoutinePickerOpen] = useState(false);
  const [cardioExercise, setCardioExercise] = useState<string | null>(null);
  // New workouts wait here until a saved draft has been resumed or discarded.
  const [ready, setReady] = useState(!!editId || !hasDraft || resumeNow);
  const [prefilled, setPrefilled] = useState(resumeNow);
  const [initialSnapshot, setInitialSnapshot] = useState<string | null>(null);
  const [closeConfirm, setCloseConfirm] = useState<'discard-edit' | 'leave-draft' | null>(null);
  // BUG-09: whether the server already considers the saved draft's day done (a real
  // session, a self-reported Completed day, or a completed program day) elsewhere —
  // undefined while checking or if the check fails/offline, in which case it's treated
  // as resumable rather than wrongly blocking the user's own unfinished work.
  const [draftDayAlreadyDone, setDraftDayAlreadyDone] = useState<boolean | undefined>(undefined);
  // BUG-10: editing an already-saved workout gets the same local-backup protection as a
  // new one, in a separate slot (WorkoutEditDraft) so it can't collide with an unrelated
  // new/live workout's draft. 'checking' blocks applying the server session until we know
  // whether a local edit-draft exists; 'pending' means one does and awaits the user's
  // explicit restore/discard choice — it is never silently applied or discarded.
  const [editDraftStatus, setEditDraftStatus] = useState<'checking' | 'none' | 'pending'>(editId ? 'checking' : 'none');
  const [pendingEditDraft, setPendingEditDraft] = useState<WorkoutEditDraft | null>(null);

  const isToday = date === todayKey;
  const isLive = !editId && live && isToday;

  // 1. Offer to resume an unfinished workout before anything else.
  const resumeDraft = (d: WorkoutDraft) => {
    setPrefilled(true);
    setDate(d.date);
    setTitle(d.title);
    setNotes(d.notes);
    setDuration(d.duration);
    setLive(d.live);
    setStartedAt(d.startedAt);
    setRoutineId(d.routineId);
    setExercises(d.exercises);
    setIdempotencyKey(d.idempotencyKey ?? createIdempotencyKey());
    setReady(true);
  };

  const discardSavedDraft = () => {
    clearWorkoutDraft();
    setExercises([]);
    setTitle('');
    setNotes('');
    setReady(true);
  };

  // BUG-09: this draft's day may already be done server-side (completed on another
  // device, or via the calendar) — don't offer "Resume" in that case, since finishing
  // it would create a confusing duplicate for a day already recorded.
  useEffect(() => {
    if (!savedDraft || !hasDraft || resumeNow || ready) return;
    let cancelled = false;
    api
      .getWorkoutDayStatus(savedDraft.date)
      .then((status) => {
        if (!cancelled) setDraftDayAlreadyDone(status.is_already_done);
      })
      .catch(() => {
        // Offline or the check failed — don't block the user from resuming their own
        // unfinished work over a connectivity hiccup.
        if (!cancelled) setDraftDayAlreadyDone(false);
      });
    return () => {
      cancelled = true;
    };
  }, [savedDraft, hasDraft, resumeNow, ready]);

  useEffect(() => {
    if (!savedDraft || !hasDraft || resumeNow || ready) return;
    if (Platform.OS === 'web') return; // Web renders the in-screen prompt card directly
    if (draftDayAlreadyDone === undefined) return; // Still checking — wait rather than flash the wrong prompt.

    if (draftDayAlreadyDone) {
      Alert.alert(
        'This day is already recorded',
        `"${savedDraft.title || 'Workout'}" from ${formatRelativeDay(new Date(savedDraft.startedAt).toISOString()).toLowerCase()} wasn't finished, but that day is already marked done. Resuming it would create a duplicate.`,
        [{ text: 'Discard draft', style: 'destructive', onPress: discardSavedDraft }],
        { cancelable: false }
      );
    } else {
      Alert.alert(
        'Resume your workout?',
        `"${savedDraft.title || 'Workout'}" from ${formatRelativeDay(new Date(savedDraft.startedAt).toISOString()).toLowerCase()} isn't finished yet.`,
        [
          { text: 'Start fresh', style: 'destructive', onPress: discardSavedDraft },
          { text: 'Resume', onPress: () => resumeDraft(savedDraft) },
        ],
        { cancelable: false }
      );
    }
  }, [savedDraft, hasDraft, resumeNow, ready, draftDayAlreadyDone]);

  const planQuery = useQuery({
    queryKey: ['workoutPlan'],
    queryFn: () => api.getWorkoutPlan(),
  });

  // Same query key/cache as the Workouts tab & dashboard — this is almost always a cache
  // hit here. Used only to source the backend's drift-corrected program-day number for the
  // "Day N" pills below, so this screen never disagrees with the Workouts tab's history.
  const statsQuery = useQuery({
    queryKey: ['dashboardStats'],
    queryFn: () => api.getDashboardStats(),
  });
  const stats = statsQuery.data;

  const todayQuery = useQuery({
    queryKey: ['todaysWorkout'],
    queryFn: () => api.getTodaysWorkout(),
    enabled: usePlan && !params.routineId,
  });
  const planDay = todayQuery.data?.today;
  const routine = planDay?.routine_details;
  const program = planQuery.data?.program || todayQuery.data?.program;

  const sessionQuery = useQuery({
    queryKey: ['workoutSession', editId],
    queryFn: () => api.getWorkoutSession(editId!),
    enabled: !!editId,
  });
  const session = sessionQuery.data;

  const applyServerSession = (s: WorkoutSession) => {
    setPrefilled(true);
    const exs = exercisesFromSession(s);
    const d = toDateKey(new Date(s.started_at));
    const mins = String(Math.max(1, Math.round((s.duration_seconds || 0) / 60)));
    setDate(d);
    setTitle(s.title ?? '');
    setNotes(s.notes ?? '');
    setDuration(mins);
    setExercises(exs);
    setInitialSnapshot(JSON.stringify([d, s.title ?? '', s.notes ?? '', mins, exs]));
  };

  const restoreEditDraft = () => {
    if (!session || !pendingEditDraft) return;
    applyServerSession(session); // baseline snapshot is the server's own state, so the
    // dirty-check below correctly treats the restored (different) values as unsaved.
    setDate(pendingEditDraft.date);
    setTitle(pendingEditDraft.title);
    setNotes(pendingEditDraft.notes);
    setDuration(pendingEditDraft.duration);
    setExercises(pendingEditDraft.exercises);
    setPendingEditDraft(null);
    setEditDraftStatus('none');
  };

  const discardEditDraft = () => {
    if (!session) return;
    clearWorkoutEditDraft();
    applyServerSession(session);
    setPendingEditDraft(null);
    setEditDraftStatus('none');
  };

  const isWaitingData = editId
    ? sessionQuery.isLoading
    : (params.dayNumber || params.routineId)
    ? planQuery.isLoading
    : usePlan
    ? todayQuery.isLoading
    : false;

  // 2. One-time prefill from plan, routineId param, or from the session being edited
  if (!prefilled && ready && !isWaitingData) {
    if (params.dayNumber || params.routineId) {
      const matchDay = params.dayNumber
        ? planQuery.data?.days?.find((d) => d.day_number === Number(params.dayNumber))
        : planQuery.data?.days?.find(
            (d) => d.routine === params.routineId || d.routine_details?.id === params.routineId
          );
      if (matchDay) {
        const rawWp: any = matchDay.workout_payload;
        const payloadExs = Array.isArray(rawWp) ? rawWp : (Array.isArray(rawWp?.exercises) ? rawWp.exercises : []);
        const relExs = matchDay.routine_details?.exercises ?? [];
        const chosenExs = relExs.length > 0 ? relExs : payloadExs;

        if (chosenExs.length > 0 || matchDay.routine_details) {
          setPrefilled(true);
          setTitle(matchDay.routine_details?.name || rawWp?.name || matchDay.label || 'Workout');
          setExercises(chosenExs.map(exerciseFromRoutine));
          setRoutineId(matchDay.routine_details?.id || matchDay.routine || null);
        } else {
          setPrefilled(true);
        }
      } else if (routine && (routine.id === params.routineId || planDay?.routine === params.routineId)) {
        setPrefilled(true);
        setTitle(routine.name || planDay?.label || 'Workout');
        setExercises((routine.exercises ?? []).map(exerciseFromRoutine));
        setRoutineId(routine.id);
      } else {
        setPrefilled(true);
      }
    } else if (usePlan && (routine || (planDay as any)?.workout_payload)) {
      setPrefilled(true);
      const rawWp: any = (planDay as any)?.workout_payload;
      const payloadExs = Array.isArray(rawWp) ? rawWp : (Array.isArray(rawWp?.exercises) ? rawWp.exercises : []);
      const relExs = routine?.exercises ?? [];
      const chosenExs = relExs.length > 0 ? relExs : payloadExs;
      setTitle(routine?.name || rawWp?.name || planDay?.label || 'Workout');
      setExercises(chosenExs.map(exerciseFromRoutine));
      if (planDay?.status !== 'COMPLETED') setRoutineId(planDay?.routine ?? null);
    } else if (session) {
      if (editDraftStatus === 'checking') {
        const found = loadWorkoutEditDraft(editId!);
        if (found) {
          setPendingEditDraft(found);
          setEditDraftStatus('pending');
        } else {
          setEditDraftStatus('none');
          applyServerSession(session);
        }
      }
      // editDraftStatus === 'pending': wait for the recovery prompt's restore/discard choice.
      // editDraftStatus === 'none' after the first pass: already applied, nothing to do.
    }
  }

  // 3. Autosave new workouts on every change.
  useEffect(() => {
    if (editId || !ready) return;
    const draft = { date, startedAt, title, notes, duration, live, routineId, exercises, idempotencyKey };
    if (draftHasContent(draft)) saveWorkoutDraft(draft);
    else clearWorkoutDraft();
  }, [editId, ready, date, startedAt, title, notes, duration, live, routineId, exercises, idempotencyKey]);

  // 3b. Autosave edits to an already-saved workout (BUG-10) — same protection, separate
  // slot. Guarded on editDraftStatus === 'none' so this can't fire while the recovery
  // prompt above is still deciding what to apply (which would overwrite the very draft
  // it's about to offer), and on an actual diff from initialSnapshot so simply opening
  // and closing an edit screen unchanged doesn't manufacture a recovery prompt next time.
  useEffect(() => {
    if (!editId || !ready || editDraftStatus !== 'none' || initialSnapshot === null) return;
    const unchanged = initialSnapshot === JSON.stringify([date, title, notes, duration, exercises]);
    if (unchanged) {
      clearWorkoutEditDraft();
      return;
    }
    saveWorkoutEditDraft({ sessionId: editId, date, title, notes, duration, exercises });
  }, [editId, ready, editDraftStatus, initialSnapshot, date, title, notes, duration, exercises]);

  // "Last time" numbers for every exercise in the workout.
  const exerciseIds = [...new Set(exercises.map((e) => e.exerciseId))].sort();
  const lastQuery = useQuery({
    queryKey: ['lastPerformance', exerciseIds.join(','), editId],
    queryFn: () => api.getLastPerformance(exerciseIds, editId ?? undefined),
    enabled: exerciseIds.length > 0,
    placeholderData: keepPreviousData,
  });

  const restTimer = useRestTimer();

  const handleLoadRoutine = (r: { id: string; name: string; exercises?: any[] }) => {
    setTitle(r.name);
    setRoutineId(r.id);
    if (r.exercises && r.exercises.length > 0) {
      setExercises(r.exercises.map(exerciseFromRoutine));
    }
    toast({ message: `Loaded routine "${r.name}"` });
  };

  const handleCopySession = (s: WorkoutSession) => {
    setTitle(s.title || 'Workout Session');
    if (s.routine) {
      setRoutineId(s.routine);
    }
    const exs = exercisesFromSession(s);
    setExercises(exs);
    toast({ message: `Copied ${exs.length} exercises from past session` });
  };

  const updateExercise = (key: string, fn: (ex: DraftExercise) => DraftExercise) =>
    setExercises((list) => list.map((ex) => (ex.key === key ? fn(ex) : ex)));

  const moveExercise = (index: number, delta: -1 | 1) =>
    setExercises((list) => {
      const target = index + delta;
      if (target < 0 || target >= list.length) return list;
      const next = [...list];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  // Links routine so program advances regardless of whether logged today or backdated.
  const linkRoutine = !editId ? routineId : null;

  const loggedSets = exercises.flatMap((ex) => {
    const isCardio = ex.isCardio || isCardioExercise(ex.name, ex.muscle);
    return isCardio
      ? ex.sets.filter((s) => (parseNumberInput(s.durationMinutes || '') ?? 0) > 0 || s.done)
      : ex.sets.filter((s) => loggedReps(s.reps));
  });
  const volume = exercises.reduce(
    (sum, ex) =>
      sum +
      ex.sets
        .filter((s) => s.done && s.type !== 'WARMUP')
        .reduce((v, s) => v + (parseNumberInput(s.weight) ?? 0) * (parseNumberInput(s.reps) ?? 0), 0),
    0
  );

  const buildPayload = (): Omit<WorkoutSessionPayload, 'routine'> => {
    const linkedPlanDay = params.dayNumber
      ? planQuery.data?.days?.find((d) => d.day_number === Number(params.dayNumber))
      : usePlan ? planDay : null;
    let start: Date;
    let seconds: number;
    if (isLive) {
      start = new Date(startedAt);
      seconds = Math.max(60, Math.round((Date.now() - startedAt) / 1000));
    } else {
      const minutes = Math.max(1, Math.round(parseNumberInput(duration) ?? 45));
      seconds = minutes * 60;
      if (session && date === toDateKey(new Date(session.started_at))) {
        start = new Date(session.started_at);
      } else if (session) {
        // Moving an edited session to another day keeps its time of day.
        const original = new Date(session.started_at);
        start = parseDateKey(date);
        start.setHours(original.getHours(), original.getMinutes(), 0, 0);
      } else if (isToday) {
        start = new Date(Date.now() - seconds * 1000);
      } else {
        const end = parseDateKey(date);
        end.setHours(18, 0, 0, 0);
        start = new Date(end.getTime() - seconds * 1000);
      }
    }

    return {
      title: title.trim() || 'Workout',
      started_at: start.toISOString(),
      duration_seconds: seconds,
      notes: notes.trim(),
      program_day_id: linkedPlanDay?.id ?? null,
      day_number: linkedPlanDay?.day_number ?? null,
      exercises: exercises
        .map((ex, i) => {
          const isCardio = ex.isCardio || isCardioExercise(ex.name, ex.muscle);
          const activeSets = isCardio
            ? ex.sets.filter((s) => (parseNumberInput(s.durationMinutes || '') ?? 0) > 0 || s.done)
            : ex.sets.filter((s) => loggedReps(s.reps));

          return {
            exercise: ex.exerciseId,
            order: i + 1,
            rest_seconds: ex.restSeconds,
            notes: ex.notes || '',
            sets: activeSets.map((s, si) => ({
              set_number: si + 1,
              set_type: s.type,
              weight_kg: parseNumberInput(s.weight) ?? 0,
              reps: Math.round(parseNumberInput(s.reps) ?? 0),
              rpe: s.rpe ? (parseNumberInput(s.rpe) ?? null) : null,
              rir: s.rir ? (parseNumberInput(s.rir) ?? null) : null,
              duration_seconds: s.durationMinutes ? Math.round((parseNumberInput(s.durationMinutes || '') ?? 0) * 60) : null,
              distance_km: parseNumberInput(s.distanceKm || '') ?? null,
              incline_percent: parseNumberInput(s.incline || '') ?? null,
              speed_kmh: parseNumberInput(s.speedKmh || '') ?? null,
              resistance_level: s.resistance ? Math.round(parseNumberInput(s.resistance || '') ?? 0) : null,
              // A typed value wins; otherwise cardio gets the same estimate shown on the card.
              calories: s.calories
                ? Math.round(parseNumberInput(s.calories || '') ?? 0)
                : isCardio
                  ? (estimateDraftSetCalories(ex, s, cardioProfile)?.kcal ?? null)
                  : null,
              heart_rate: s.heartRate ? Math.round(parseNumberInput(s.heartRate || '') ?? 0) : null,
              intensity: s.intensity || (isCardio ? 'Zone 2' : ''),
              completed: s.done,
            })),
          };
        })
        .filter((ex) => ex.sets.length > 0),
    };
  };

  const [celebratingPr, setCelebratingPr] = useState<PrCelebrationData | null>(null);
  const [pendingSummaryNav, setPendingSummaryNav] = useState<(() => void) | null>(null);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editId) {
        return { session: await api.updateWorkoutSession(editId, buildPayload()), queued: false };
      }
      const payload = { ...buildPayload(), routine: linkRoutine, idempotency_key: idempotencyKey };
      try {
        return { session: await api.createWorkoutSession(payload), queued: false };
      } catch (err) {
        if (!isTransientApiError(err)) throw err;
        // BUG-11: bad gym wifi must not lose a finished workout. Persisted locally before
        // we report success; retried automatically once back online (see offlineQueue.ts).
        // The local draft is cleared since the queue now durably owns this write.
        enqueueOperation('workout', { session: payload }, payload.title || 'Workout');
        return { session: null, queued: true };
      }
    },
    onSuccess: async ({ session, queued }: { session: any; queued: boolean }) => {
      haptics.success();
      if (editId) clearWorkoutEditDraft();
      else clearWorkoutDraft();
      await invalidateTrackingData(queryClient);
      if (queued) {
        toast({ message: "Saved on this device — this workout will sync once you're back online." });
        router.back();
        return;
      }
      const goToSummary = () => router.replace({ pathname: '/workout/complete', params: { id: session.id } });
      if (session?.new_prs && session.new_prs.length > 0) {
        setCelebratingPr(session.new_prs[0]);
        setPendingSummaryNav(() => goToSummary);
      } else {
        goToSummary();
      }
    },
    onError: (err) => {
      haptics.error();
      Alert.alert("Couldn't save workout", `${extractErrorMessage(err)}${editId ? '' : '\n\nYour workout is kept on this device.'}`);
    },
  });

  const onSave = () => {
    if (exercises.length > 0 && loggedSets.length === 0) {
      Alert.alert('No sets entered', 'Enter reps for at least one set, or remove the empty exercises.');
      return;
    }
    const unchecked = loggedSets.some((s) => !s.done);
    if (unchecked) {
      Alert.alert('Some sets are not ticked', 'Only ticked sets count toward volume and personal records. Save anyway?', [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Save', onPress: () => saveMutation.mutate() },
      ]);
      return;
    }
    saveMutation.mutate();
  };

  const onClose = () => {
    if (editId) {
      const dirty =
        initialSnapshot !== null && initialSnapshot !== JSON.stringify([date, title, notes, duration, exercises]);
      if (!dirty) return router.back();
      setCloseConfirm('discard-edit');
      return;
    }
    if (!draftHasContent({ exercises, title, notes })) {
      clearWorkoutDraft();
      return router.back();
    }
    setCloseConfirm('leave-draft');
  };

  const screenTitle = editId ? 'Edit workout' : 'Workout';

  // If there's an unfinished draft, show the prompt directly in-screen so it never hangs
  // waiting for platform alert callbacks that might not fire on web.
  if (!ready && hasDraft && savedDraft) {
    const dayAlreadyRecorded = draftDayAlreadyDone === true;
    return (
      <SheetScreen title={screenTitle} onClose={() => router.back()}>
        <Card style={styles.resumeCard}>
          <View style={styles.resumeIconWrap}>
            <Sparkles size={24} color={colors.primaryLight} />
          </View>
          <Text style={styles.resumeTitle}>
            {dayAlreadyRecorded ? 'This day is already recorded' : 'Resume unfinished workout?'}
          </Text>
          <Text style={styles.resumeSubtitle}>
            {dayAlreadyRecorded
              ? `"${savedDraft.title || 'Workout'}" from ${formatRelativeDay(new Date(savedDraft.startedAt).toISOString()).toLowerCase()} wasn't finished, but that day is already marked done. Resuming it would create a duplicate.`
              : `"${savedDraft.title || 'Workout'}" from ${formatRelativeDay(new Date(savedDraft.startedAt).toISOString()).toLowerCase()} isn't finished yet.`}
          </Text>
          <View style={styles.resumeBtnCol}>
            {!dayAlreadyRecorded && (
              <Button
                title="Resume workout"
                size="lg"
                onPress={() => resumeDraft(savedDraft)}
                style={styles.resumeActionBtn}
              />
            )}
            <Button
              title={dayAlreadyRecorded ? 'Discard draft' : params.routineId ? 'Start planned workout' : 'Start fresh'}
              variant="secondary"
              size="lg"
              onPress={discardSavedDraft}
              style={styles.resumeActionBtn}
            />
          </View>
        </Card>
      </SheetScreen>
    );
  }

  if (isWaitingData) {
    return (
      <SheetScreen title={screenTitle} onClose={() => router.back()}>
        <ActivityIndicator color={colors.primaryLight} />
      </SheetScreen>
    );
  }

  // BUG-10: unsaved local edits to this already-saved workout survived an app kill or a
  // failed save — never silently apply or discard them, let the user choose.
  if (editDraftStatus === 'pending' && pendingEditDraft) {
    return (
      <SheetScreen title={screenTitle} onClose={() => router.back()}>
        <Card style={styles.resumeCard}>
          <View style={styles.resumeIconWrap}>
            <Sparkles size={24} color={colors.primaryLight} />
          </View>
          <Text style={styles.resumeTitle}>Restore unsaved edits?</Text>
          <Text style={styles.resumeSubtitle}>
            You have unsaved changes to this workout from {formatDraftAge(pendingEditDraft.updatedAt)}. Restore them, or
            discard and reload the last saved version.
          </Text>
          <View style={styles.resumeBtnCol}>
            <Button title="Restore my edits" size="lg" onPress={restoreEditDraft} style={styles.resumeActionBtn} />
            <Button
              title="Discard and reload saved version"
              variant="secondary"
              size="lg"
              onPress={discardEditDraft}
              style={styles.resumeActionBtn}
            />
          </View>
        </Card>
      </SheetScreen>
    );
  }

  if (editId && sessionQuery.isError) {
    return (
      <SheetScreen title={screenTitle}>
        <Text style={styles.errorText}>{extractErrorMessage(sessionQuery.error)}</Text>
      </SheetScreen>
    );
  }

  return (
    <SheetScreen
      title={screenTitle}
      subtitle={linkRoutine ? "Completes today's planned session" : undefined}
      onClose={onClose}
      footer={
        <>
          <RestTimerBar timer={restTimer} />
          {loggedSets.length > 0 && (
            <Text style={styles.summary}>
              {loggedSets.length} {loggedSets.length === 1 ? 'set' : 'sets'} · {formatVolume(volume)}
            </Text>
          )}
          <Button
            title={editId ? 'Save changes' : 'Finish workout'}
            size="lg"
            loading={saveMutation.isPending}
            onPress={onSave}
          />
        </>
      }
    >
      {!editId && isToday && (
        <View style={styles.clockRow}>
          {isLive ? (
            <>
              <LiveClock startedAt={startedAt} />
              <PressableScale
                haptic="selection"
                onPress={() => {
                  setDuration(String(Math.max(1, Math.round((Date.now() - startedAt) / 60_000))));
                  setLive(false);
                }}
                style={styles.clockEdit}
                accessibilityLabel="Enter duration manually"
              >
                <Pencil size={14} color={colors.textSecondary} />
                <Text style={styles.clockEditText}>Set manually</Text>
              </PressableScale>
            </>
          ) : (
            <PressableScale
              haptic="selection"
              onPress={() => setLive(true)}
              style={styles.clockEdit}
              accessibilityLabel="Use the running workout clock"
            >
              <Clock size={14} color={colors.textSecondary} />
              <Text style={styles.clockEditText}>Use live timer</Text>
            </PressableScale>
          )}
        </View>
      )}

      {/* Quick date shortcuts */}
      <View style={styles.quickDateRow}>
        {[
          { label: 'Today', key: todayKey },
          { label: 'Yesterday', key: shiftDateKey(todayKey, -1) },
          { label: '2d ago', key: shiftDateKey(todayKey, -2) },
          { label: '3d ago', key: shiftDateKey(todayKey, -3) },
        ].map((item) => {
          const isSelected = date === item.key;
          const dObj = parseDateKey(item.key);
          const dateStr = dObj.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
          // Backend's drift-corrected day number first; the naive calendar-offset guess
          // only covers dates outside the dashboard-stats window (see format.ts).
          const pillProgDay =
            stats?.calendar_days?.[item.key]?.program_day?.day_number ??
            getDateProgramDayNumber(program?.start_date, item.key, program?.duration_days);
          return (
            <PressableScale
              key={item.key}
              haptic="selection"
              onPress={() => {
                setDate(item.key);
                if (item.key !== todayKey) {
                  setLive(false);
                }
              }}
              style={[styles.quickDatePill, isSelected && styles.quickDatePillActive]}
            >
              <Text style={[styles.quickDateText, isSelected && styles.quickDateTextActive]}>
                {item.label}
              </Text>
              <Text style={[styles.quickDateSubtext, isSelected && styles.quickDateSubtextActive]}>
                {pillProgDay ? `D${pillProgDay} · ` : ''}{dateStr}
              </Text>
            </PressableScale>
          );
        })}
      </View>

      {!isToday && (
        <View style={styles.pastDateBanner}>
          <Clock size={14} color={colors.amber} />
          <Text style={styles.pastDateBannerText}>
            Logging past workout: {(() => {
              const progDayNum =
                stats?.calendar_days?.[date]?.program_day?.day_number ??
                getDateProgramDayNumber(program?.start_date, date, program?.duration_days);
              const dObj = parseDateKey(date);
              const formattedDate = dObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
              return `${progDayNum ? `Day ${progDayNum} · ` : ''}${formatRelativeDay(date)} (${formattedDate})`;
            })()}
          </Text>
        </View>
      )}

      <DateNavigator date={date} onChange={setDate} />

      <Input label="Workout name" placeholder="e.g. Push day" value={title} onChangeText={setTitle} />
      {!isLive && (
        <Input
          label="Duration (minutes)"
          keyboardType="number-pad"
          value={duration}
          onChangeText={setDuration}
          leftIcon={<Clock size={18} color={colors.amber} />}
        />
      )}

      {exercises.map((ex, i) => (
        <ExerciseCard
          key={ex.key}
          exercise={ex}
          index={i}
          count={exercises.length}
          last={lastQuery.data?.[ex.exerciseId]}
          onChange={(fn) => updateExercise(ex.key, fn)}
          onRemove={() => {
            const remove = () => setExercises((list) => list.filter((e) => e.key !== ex.key));
            if (!ex.sets.some((s) => s.done || s.reps || s.weight)) return remove();
            haptics.warning();
            Alert.alert(`Remove ${ex.name}?`, 'The sets you entered for it will be lost.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Remove', style: 'destructive', onPress: remove },
            ]);
          }}
          onMove={(delta) => moveExercise(i, delta)}
          onSetCompleted={(rest) => restTimer.start(rest)}
        />
      ))}

      {exercises.length === 0 && (
        <Card elevated style={styles.emptyCard}>
          <Text style={styles.emptyCardTitle}>No exercises added</Text>
          <Text style={styles.emptyCardDesc}>
            Load a scheduled routine from your plan, pick from your routines, or add exercises manually.
          </Text>
          <View style={styles.emptyCardActions}>
            <Button
              title="Load routine / plan"
              icon={<Sparkles size={16} color="#FFFFFF" />}
              iconPosition="left"
              onPress={() => setRoutinePickerOpen(true)}
              style={{ flex: 1 }}
            />
            <Button
              title="Add exercise"
              variant="outline"
              icon={<Plus size={16} color={colors.primaryLight} />}
              iconPosition="left"
              onPress={() => setPickerOpen(true)}
              style={{ flex: 1 }}
            />
          </View>
        </Card>
      )}

      {exercises.length > 0 && (
        <View style={styles.exerciseActionRow}>
          <Button
            title="Add exercise"
            variant="outline"
            icon={<Plus size={18} color={colors.primaryLight} />}
            iconPosition="left"
            onPress={() => setPickerOpen(true)}
            style={{ flex: 1 }}
          />
          <Button
            title="Load routine"
            variant="secondary"
            icon={<Sparkles size={16} color={colors.cyan} />}
            iconPosition="left"
            onPress={() => setRoutinePickerOpen(true)}
            style={{ flex: 1 }}
          />
        </View>
      )}

      <Input
        label="Notes"
        placeholder="How did it feel?"
        value={notes}
        onChangeText={setNotes}
        multiline
        style={styles.notes}
        containerStyle={styles.notesContainer}
      />

      <ExercisePicker
        visible={pickerOpen}
        selectedIds={exerciseIds}
        onClose={() => setPickerOpen(false)}
        onPick={(e) => {
          setPickerOpen(false);
          const isCardio = e.muscleSlug === 'cardio' || isCardioExercise(e.name, e.muscle);
          if (isCardio) {
            setExercises((list) => [
              ...list,
              {
                key: nextKey(),
                exerciseId: e.id,
                name: e.name,
                muscle: e.muscle,
                restSeconds: 0,
                isCardio: true,
                metValue: e.metValue,
                sets: [newCardioSet('20', e.name.toLowerCase().includes('incline') ? '10' : '0', '4.8', 'Zone 2')],
              },
            ]);
            return;
          }
          setExercises((list) => [
            ...list,
            { key: nextKey(), exerciseId: e.id, name: e.name, muscle: e.muscle, restSeconds: 90, sets: [newSet(), newSet(), newSet()] },
          ]);
        }}
      />

      <RoutinePicker
        visible={routinePickerOpen}
        onClose={() => setRoutinePickerOpen(false)}
        onSelectRoutine={handleLoadRoutine}
        onSelectSession={handleCopySession}
        activeRoutineId={routineId}
      />

      <CardioLogModal
        visible={cardioExercise !== null}
        date={date}
        exerciseName={cardioExercise ?? undefined}
        onClose={() => setCardioExercise(null)}
        onSaved={() => {
          setCardioExercise(null);
          toast({ message: 'Cardio session logged' });
        }}
      />

      <ConfirmModal
        visible={closeConfirm === 'discard-edit'}
        title="Discard changes?"
        message="Your edits to this workout will be lost."
        cancelLabel="Keep editing"
        onCancel={() => setCloseConfirm(null)}
        actions={[
          {
            label: 'Discard',
            variant: 'danger',
            onPress: () => {
              clearWorkoutEditDraft();
              setCloseConfirm(null);
              router.back();
            },
          },
        ]}
      />

      <ConfirmModal
        visible={closeConfirm === 'leave-draft'}
        title="Leave this workout?"
        message="It stays saved on this device — resume it any time from the Workouts tab."
        cancelLabel="Keep going"
        onCancel={() => setCloseConfirm(null)}
        actions={[
          {
            label: 'Discard',
            variant: 'danger',
            onPress: () => {
              setCloseConfirm(null);
              clearWorkoutDraft();
              router.back();
            },
          },
          {
            label: 'Save for later',
            variant: 'secondary',
            onPress: () => {
              setCloseConfirm(null);
              router.back();
            },
          },
        ]}
      />

      <PrCelebrationModal
        visible={!!celebratingPr}
        pr={celebratingPr}
        onClose={() => {
          setCelebratingPr(null);
          pendingSummaryNav?.();
          setPendingSummaryNav(null);
        }}
      />
    </SheetScreen>
  );
}

/** Isolated so the per-second tick doesn't re-render the whole logger. */
function LiveClock({ startedAt }: { startedAt: number }) {
  const styles = useStyles();
  const now = useNow(true, 1000);
  const pulse = useSharedValue(1);

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.65, { duration: 900, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [pulse]);

  const animatedHalo = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
    opacity: Math.max(0, 0.7 - (pulse.value - 1) * 0.9),
  }));

  return (
    <View style={styles.clock} accessibilityLabel={`Workout time ${formatClock((now - startedAt) / 1000)}`}>
      <View style={styles.liveDotWrap}>
        <Animated.View style={[styles.liveDotHalo, animatedHalo]} />
        <View style={styles.liveDot} />
      </View>
      <Text style={styles.clockText}>{formatClock((now - startedAt) / 1000)}</Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  clockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  clock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  liveDotWrap: {
    width: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDotHalo: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.error,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.error,
  },
  clockText: {
    fontSize: 28,
    fontWeight: '900',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
  },
  clockEdit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceElevated,
  },
  clockEditText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  summary: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textMuted,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  emptyHint: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    marginVertical: spacing.lg,
  },
  addExerciseBtn: {
    marginBottom: spacing.lg,
  },
  notes: {
    minHeight: 70,
    textAlignVertical: 'top',
  },
  notesContainer: {
    marginBottom: 0,
  },
  errorText: {
    fontSize: 14,
    color: colors.error,
  },
  quickDateRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  quickDatePill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickDatePillActive: {
    backgroundColor: colors.primarySurface,
    borderColor: colors.primaryLight,
  },
  quickDateText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  quickDateTextActive: {
    color: colors.primaryLight,
    fontWeight: '800',
  },
  quickDateSubtext: {
    fontSize: 9,
    fontWeight: '600',
    color: colors.textMuted,
    marginTop: 1,
  },
  quickDateSubtextActive: {
    color: colors.primaryLight,
  },
  pastDateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(217, 119, 6, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(217, 119, 6, 0.3)',
    marginBottom: spacing.sm,
  },
  pastDateBannerText: {
    fontSize: 12,
    color: colors.amber,
    fontWeight: '600',
  },
  emptyCard: {
    padding: spacing.md,
    gap: spacing.xs,
    marginVertical: spacing.md,
  },
  emptyCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  emptyCardDesc: {
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 17,
  },
  emptyCardActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  exerciseActionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  resumeCard: {
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.xl,
    backgroundColor: colors.surface,
  },
  resumeIconWrap: {
    width: 52,
    height: 52,
    borderRadius: radius.full,
    backgroundColor: colors.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  resumeTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  resumeSubtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: spacing.sm,
  },
  resumeBtnCol: {
    width: '100%',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  resumeActionBtn: {
    width: '100%',
  },
}));
