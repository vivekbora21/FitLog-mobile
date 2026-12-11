import React, { useMemo, useState } from 'react';
import { Alert, View, Text, ScrollView, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { CalendarDays, ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react-native';
import { api, extractErrorMessage } from '../src/api/client';
import { ExercisePicker } from '../src/features/workout/ExercisePicker';
import { EditDayModal, type EditableExercise } from '../src/features/workout/EditDayModal';
import { Button, EmptyState, ErrorState, PressableScale, ScreenSkeleton } from '../src/components/ui';
import { DayActionModal, WeekCalendar } from '../src/features/calendar';
import { PlanHeroCard } from '../src/features/plan/PlanHeroCard';
import { PlanWeekdaysCard } from '../src/features/plan/PlanWeekdaysCard';
import { PlanDayCard } from '../src/features/plan/PlanDayCard';
import { usePlanStyles } from '../src/features/plan/plan.styles';
import { useTheme } from '../src/theme';
import { formatDateKey, toDateKey } from '../src/lib/format';
import { haptics } from '../src/lib/haptics';
import { invalidateWorkoutData } from '../src/lib/queries';
import { useCalendar } from '../src/providers/calendar';

const enter = (i: number) => FadeInDown.delay(60 + i * 60).duration(420);

function cleanWorkoutTitle(value?: string | null) {
  return value?.replace(/^Day\s+\d+(?:\s*\(Optional\))?\s*:\s*/i, '').trim() || '';
}

function templateDayLabel(value?: string | null) {
  const match = value?.match(/^Day\s+(\d+)/i);
  return match ? `Weekly rotation · Day ${match[1]}` : null;
}

export default function PlanScreen() {
  const { colors } = useTheme();
  const styles = usePlanStyles();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { selectedDate: calendarDate, setSelectedDate: setCalendarDate } = useCalendar();
  const todayKey = useMemo(() => toDateKey(new Date()), []);

  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ['workoutPlan'],
    queryFn: () => api.getWorkoutPlan(),
  });

  const { data: stats } = useQuery({
    queryKey: ['dashboardStats'],
    queryFn: () => api.getDashboardStats(),
  });

  const program = data?.program ?? null;
  const days = data?.days ?? [];
  const currentDay = program?.current_day ?? 1;
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [showMissedExercises, setShowMissedExercises] = useState(false);
  const [activeDayModal, setActiveDayModal] = useState<string | null>(null);

  const calendarMappedDay = stats?.calendar_days?.[calendarDate]?.program_day?.day_number;
  const shownDay = selectedDay ?? calendarMappedDay ?? currentDay;
  const day = days.find((d) => d.day_number === shownDay);
  const routine = day?.routine_details;
  const exercises = useMemo(() => routine?.exercises ?? [], [routine]);
  const payloadExercises: any[] = useMemo(() => {
    if (exercises.length > 0) return [];
    const rawPayload = day?.workout_payload as any;
    if (Array.isArray(rawPayload)) return rawPayload;
    return Array.isArray(rawPayload?.exercises) ? rawPayload.exercises : [];
  }, [exercises.length, day?.workout_payload]);
  const completed = days.filter((d) => d.status === 'COMPLETED').length;
  const planState = data?.plan_state;
  const duration = planState?.effective_duration_days ?? program?.duration_days ?? days.length;
  const completedWorkouts = planState?.completed_workout_count ?? completed;
  const completionPercent = planState?.calendar_progress_percent ?? (completed / Math.max(duration, 1)) * 100;
  const remaining = planState?.remaining_calendar_days ?? Math.max(duration - completed, 0);
  const displayDay = Math.min(duration, planState?.elapsed_calendar_days ?? currentDay);
  const workoutTitle = cleanWorkoutTitle(routine?.name) || cleanWorkoutTitle(day?.label) || 'Plan day unavailable';
  const workoutTemplateLabel = templateDayLabel(day?.label || routine?.name);

  const matchingCalendarDay = useMemo(() => {
    if (!stats?.calendar_days) return null;
    if (calendarDate && stats.calendar_days[calendarDate]) {
      const cd = stats.calendar_days[calendarDate];
      if (cd.program_day?.day_number === shownDay || cd.has_workout || cd.status === 'COMPLETED') {
        return cd;
      }
    }
    const completedEntry = Object.values(stats.calendar_days).find(
      (cd) =>
        cd.program_day?.day_number === shownDay &&
        (cd.has_workout || cd.status === 'COMPLETED' || (cd as any).session_id)
    );
    if (completedEntry) return completedEntry;

    const mappedEntry = Object.values(stats.calendar_days).find(
      (cd) => cd.program_day?.day_number === shownDay
    );
    if (mappedEntry) return mappedEntry;

    if (calendarDate && stats.calendar_days[calendarDate]) {
      return stats.calendar_days[calendarDate];
    }
    if (day?.calendar_date && stats.calendar_days[day.calendar_date]) {
      return stats.calendar_days[day.calendar_date];
    }
    return null;
  }, [stats?.calendar_days, calendarDate, day?.calendar_date, shownDay]);

  const completedSessionId = day?.completed_session_id || (matchingCalendarDay as any)?.session_id || null;
  const completedDurationSeconds =
    day?.completed_duration_seconds ||
    (matchingCalendarDay?.duration_min ? matchingCalendarDay.duration_min * 60 : null);
  const completedVolumeKg = day?.completed_volume_kg || matchingCalendarDay?.volume_kg || null;
  const completedExerciseCount =
    day?.completed_exercise_count ||
    matchingCalendarDay?.exercises_count ||
    (routine?.exercises?.length || 0);
  const completedSessionTitle =
    day?.completed_session_title ||
    matchingCalendarDay?.workout_title ||
    (matchingCalendarDay as any)?.session_title ||
    routine?.name ||
    day?.label ||
    'Workout Session';
  const completedExercises = (day?.completed_session?.exercises || (matchingCalendarDay as any)?.session?.exercises || []) as any[];

  const hasLoggedSession = Boolean(
    completedSessionId || matchingCalendarDay?.has_workout || (matchingCalendarDay as any)?.session_id
  );
  const calendarMarkedCompleted = matchingCalendarDay?.status === 'COMPLETED';
  const displayedDayStatus =
    hasLoggedSession || calendarMarkedCompleted || day?.status === 'COMPLETED'
      ? 'COMPLETED'
      : day?.status;
  const isMissedOrSkipped =
    displayedDayStatus !== 'COMPLETED' &&
    day?.status !== 'COMPLETED' &&
    (day?.status === 'MISSED' || matchingCalendarDay?.status === 'SKIPPED') &&
    !hasLoggedSession &&
    !calendarMarkedCompleted;

  const statusMutation = useMutation({
    mutationFn: (newStatus: 'COMPLETED' | 'MISSED' | 'UPCOMING' | 'REST') =>
      api.updateProgramDay({ day_number: shownDay, status: newStatus }),
    onSuccess: async () => {
      haptics.success();
      await invalidateWorkoutData(queryClient);
    },
    onError: (err) => {
      haptics.error();
      Alert.alert("Couldn't update plan day", extractErrorMessage(err));
    },
  });

  const weekdaysMutation = useMutation({
    mutationFn: (weekdays: number[]) => api.updatePlanWeekdays(program!.id, weekdays),
    onSuccess: async () => {
      haptics.success();
      await queryClient.invalidateQueries({ queryKey: ['workoutPlan'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
    },
    onError: (err) => {
      haptics.error();
      Alert.alert("Couldn't update rest days", extractErrorMessage(err));
    },
  });

  const [editDayModalVisible, setEditDayModalVisible] = useState(false);
  const [editDayModalKey, setEditDayModalKey] = useState(0);
  const editableExercises: EditableExercise[] = useMemo(() => {
    const source: any[] = exercises.length > 0 ? exercises : payloadExercises;
    return source.map((ex) => ({
      exercise_id: ex.swap ? ex.swap.exercise : (ex.exercise || ex.exercise_id),
      exercise_name: ex.swap ? ex.swap.exercise_name : (ex.exercise_name || ex.name || 'Exercise'),
      primary_muscle: ex.swap ? (ex.swap.primary_muscle ?? undefined) : (ex.primary_muscle || ex.focus),
      target_sets: ex.target_sets ?? ex.sets ?? 3,
      target_reps: String(ex.target_reps ?? ex.reps ?? '8-12'),
      rest_seconds: ex.rest_seconds ?? 90,
      target_rpe: ex.target_rpe ?? ex.rpe ?? null,
      suggested_weight_kg: ex.suggested_weight_kg ?? null,
      focus: ex.focus || '',
      notes: ex.notes || '',
    }));
  }, [exercises, payloadExercises]);

  const [swapTarget, setSwapTarget] = useState<{ dayNumber: number; routineExerciseId: string } | null>(null);
  const swapMutation = useMutation({
    mutationFn: (payload: { day_number: number; routine_exercise_id: string; exercise_id: string }) =>
      api.swapExercise(payload),
    onSuccess: async () => {
      haptics.success();
      await invalidateWorkoutData(queryClient);
      await refetch();
      queryClient.invalidateQueries({ queryKey: ['todaysWorkout'] });
      setSwapTarget(null);
    },
    onError: (err) => {
      haptics.error();
      Alert.alert("Couldn't swap exercise", extractErrorMessage(err));
    },
  });

  const planDayDate = calendarDate || day?.calendar_date || null;

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(tabs)/workouts');
  };

  const selectedDayDate = calendarDate
    ? {
        formattedShort: formatDateKey(calendarDate, { day: 'numeric', month: 'short' }),
        formattedFull: formatDateKey(calendarDate, { weekday: 'short', day: 'numeric', month: 'short' }),
      }
    : null;

  const selectDay = (n: number) => {
    haptics.selection();
    setSelectedDay(Math.min(Math.max(1, n), Math.max(duration, 1)));
    setShowMissedExercises(false);
  };

  const selectCalendarDate = (dateKey: string) => {
    haptics.selection();
    setCalendarDate(dateKey);
    const mappedDayNumber =
      stats?.calendar_days?.[dateKey]?.program_day?.day_number ??
      days.find((item) => item.calendar_date === dateKey)?.day_number;
    if (mappedDayNumber) {
      selectDay(mappedDayNumber);
    }
  };

  const handleRefresh = async () => {
    haptics.light();
    await Promise.all([
      refetch(),
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] }),
      queryClient.invalidateQueries({ queryKey: ['todaysWorkout'] }),
    ]);
  };

  const navigateToLogWorkout = () => {
    router.push({
      pathname: '/workout/log',
      params: {
        plan: '1',
        routineId: routine?.id,
        dayNumber: String(shownDay),
        date: planDayDate || undefined,
      },
    });
  };

  const header = (
    <View style={styles.topBar}>
      <PressableScale haptic="selection" onPress={goBack} style={styles.iconBtn} accessibilityLabel="Back">
        <ChevronLeft size={22} color={colors.textPrimary} />
      </PressableScale>
      <Text style={styles.topTitle}>Workout plan</Text>
      <PressableScale
        haptic="selection"
        onPress={() => router.push('/plan-select')}
        style={[styles.iconBtn, styles.iconBtnTinted]}
        accessibilityLabel="Change plan"
      >
        <SlidersHorizontal size={18} color={colors.primaryLight} />
      </PressableScale>
    </View>
  );

  if (isLoading && !data) {
    return (
      <SafeAreaView style={styles.safeArea}>
        {header}
        <ScreenSkeleton />
      </SafeAreaView>
    );
  }

  if (isError && !data) {
    return (
      <SafeAreaView style={styles.safeArea}>
        {header}
        <ErrorState
          title="Couldn't load your plan"
          message={extractErrorMessage(error)}
          onRetry={() => refetch()}
          retrying={isRefetching}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      {header}
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={handleRefresh}
            tintColor={colors.primaryLight}
            colors={[colors.primaryLight]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
        {!program ? (
          <EmptyState
            icon={<CalendarDays size={26} color={colors.primaryLight} />}
            title="No active plan"
            description="Pick a goal — Cut, Bulk, Focus, Recomp or Habit — and FitLog schedules your training days."
            action={
              <Button
                title="Choose a plan"
                icon={<SlidersHorizontal size={16} color="#FFFFFF" />}
                iconPosition="left"
                onPress={() => router.push('/plan-select')}
              />
            }
          />
        ) : (
          <>
            <PlanHeroCard
              program={program}
              planState={planState}
              duration={duration}
              displayDay={displayDay}
              completedWorkouts={completedWorkouts}
              completionPercent={completionPercent}
              remaining={remaining}
            />

            <PlanWeekdaysCard
              weekdays={program.weekdays}
              saving={weekdaysMutation.isPending}
              onSave={(weekdays) => weekdaysMutation.mutateAsync(weekdays)}
            />

            <Animated.View entering={enter(2)} style={styles.calendarSection}>
              <WeekCalendar
                selectedDate={calendarDate}
                onSelectDate={selectCalendarDate}
                calendarDays={stats?.calendar_days}
                heatmap={stats?.activity_heatmap || {}}
                workoutsThisWeek={stats?.workouts_this_week}
                weeklyTarget={stats?.weekly_workouts_target}
                showMonth
              />
            </Animated.View>

            <Animated.View entering={enter(2)}>
              <View style={styles.dayStepperBar}>
                <PressableScale
                  haptic="selection"
                  disabled={shownDay <= 1}
                  onPress={() => selectDay(shownDay - 1)}
                  style={[styles.stepperArrowBtn, shownDay <= 1 && { opacity: 0.4 }]}
                  accessibilityLabel="Previous program day"
                >
                  <ChevronLeft size={16} color={colors.textPrimary} />
                </PressableScale>

                <PressableScale
                  haptic="selection"
                  onPress={() => selectDay(currentDay)}
                  style={styles.stepperCenterPill}
                >
                  <Text style={styles.stepperCenterText}>
                    Day {shownDay} of {duration}
                    {shownDay !== currentDay ? ` · Jump to Today (D${currentDay})` : ' · Active'}
                  </Text>
                </PressableScale>

                <PressableScale
                  haptic="selection"
                  disabled={shownDay >= duration}
                  onPress={() => selectDay(shownDay + 1)}
                  style={[styles.stepperArrowBtn, shownDay >= duration && { opacity: 0.4 }]}
                  accessibilityLabel="Next program day"
                >
                  <ChevronRight size={16} color={colors.textPrimary} />
                </PressableScale>
              </View>

              <PlanDayCard
                shownDay={shownDay}
                currentDay={currentDay}
                day={day}
                matchingCalendarDay={matchingCalendarDay}
                selectedDayDate={selectedDayDate}
                planDayDate={planDayDate}
                todayKey={todayKey}
                workoutTitle={workoutTitle}
                workoutTemplateLabel={workoutTemplateLabel}
                displayedDayStatus={displayedDayStatus}
                isMissedOrSkipped={isMissedOrSkipped}
                showMissedExercises={showMissedExercises}
                onToggleMissedExercises={() => setShowMissedExercises((v) => !v)}
                exercises={exercises}
                payloadExercises={payloadExercises}
                completedSessionId={completedSessionId}
                completedSessionTitle={completedSessionTitle}
                completedDurationSeconds={completedDurationSeconds}
                completedVolumeKg={completedVolumeKg}
                completedExerciseCount={completedExerciseCount}
                completedExercises={completedExercises}
                statusPending={statusMutation.isPending}
                onUpdateStatus={(newStatus) => statusMutation.mutate(newStatus)}
                onOpenDayModal={setActiveDayModal}
                onOpenEditDayModal={() => {
                  setEditDayModalKey((k) => k + 1);
                  setEditDayModalVisible(true);
                }}
                onLogWorkout={navigateToLogWorkout}
                onViewSession={(sessionId) => router.push(`/workout/${sessionId}`)}
                onSwapTarget={(routineExerciseId) => setSwapTarget({ dayNumber: shownDay, routineExerciseId })}
                onRevertSwap={(routineExerciseId, exerciseId) =>
                  swapMutation.mutate({
                    day_number: shownDay,
                    routine_exercise_id: routineExerciseId,
                    exercise_id: exerciseId,
                  })
                }
              />

              <Text style={styles.footnote}>
                The program day advances when you complete a session — missed calendar days never skip training.
              </Text>
            </Animated.View>
          </>
        )}
      </ScrollView>

      <ExercisePicker
        visible={!!swapTarget}
        selectedIds={exercises.map((ex) => ex.swap?.exercise ?? ex.exercise)}
        onClose={() => setSwapTarget(null)}
        onPick={(picked) => {
          if (!swapTarget) return;
          swapMutation.mutate({
            day_number: swapTarget.dayNumber,
            routine_exercise_id: swapTarget.routineExerciseId,
            exercise_id: picked.id,
          });
        }}
      />

      <EditDayModal
        key={editDayModalKey}
        visible={editDayModalVisible}
        onClose={() => setEditDayModalVisible(false)}
        dayNumber={shownDay}
        dayLabel={workoutTitle}
        initialExercises={editableExercises}
      />

      {activeDayModal && (
        <DayActionModal
          visible={!!activeDayModal}
          dateKey={activeDayModal}
          dayInfo={stats?.calendar_days ? stats.calendar_days[activeDayModal] : null}
          onClose={() => setActiveDayModal(null)}
          onStatusUpdated={() => {
            refetch();
            queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
            queryClient.invalidateQueries({ queryKey: ['todaysWorkout'] });
          }}
        />
      )}
    </SafeAreaView>
  );
}
