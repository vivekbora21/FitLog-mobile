import React, { useCallback, useMemo, useState } from 'react';
import { Alert, View, Text, ScrollView, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { CalendarDays, ChevronDown, ChevronRight, Plus, Trophy } from 'lucide-react-native';
import { api, extractErrorMessage } from '../../src/api/client';
import { Button, ErrorState, PressableScale, ScreenHeader, ScreenSkeleton } from '../../src/components/ui';
import { DayActionModal, WeekCalendar } from '../../src/features/calendar';
import { useTabBarClearance } from '../../src/components/navigation/TabBar';
import { spacing, useTheme } from '../../src/theme';
import type { WorkoutSession } from '../../src/types';
import { ExercisePicker } from '../../src/features/workout/ExercisePicker';
import { CardioSection } from '../../src/features/workout/CardioSection';
import {
  formatDayLabel,
  getDateProgramDayNumber,
  getProgramDayDate,
  shiftDateKey,
  toDateKey,
} from '../../src/lib/format';
import { haptics } from '../../src/lib/haptics';
import { invalidateWorkoutData } from '../../src/lib/queries';
import { ResumeWorkoutBanner } from '../../src/features/workout/ResumeWorkoutBanner';
import { draftHasContent, loadWorkoutDraft } from '../../src/features/workout/draft';
import { useCalendar } from '../../src/providers/calendar';
import { useWorkoutsStyles } from '../../src/features/workouts/workouts.styles';
import { WorkoutSummaryTiles } from '../../src/features/workouts/WorkoutSummaryTiles';
import { TodaySessionCard } from '../../src/features/workouts/TodaySessionCard';
import {
  OpenDayRow,
  RestDayRow,
  SelectedDateCard,
  SessionRow,
  SkippedDayRow,
} from '../../src/features/workouts/WorkoutHistoryRows';

const enter = (i: number) => FadeInDown.delay(60 + i * 60).duration(420);

export default function WorkoutsScreen() {
  const { colors } = useTheme();
  const styles = useWorkoutsStyles();
  const bottomClearance = useTabBarClearance();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [mountedAt] = useState(() => Date.now());
  const [hasActiveDraft, setHasActiveDraft] = useState(false);

  useFocusEffect(
    useCallback(() => {
      const d = loadWorkoutDraft();
      setHasActiveDraft(!!d && draftHasContent(d));
    }, [])
  );

  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const { selectedDate, setSelectedDate } = useCalendar();
  const [activeDayModal, setActiveDayModal] = useState<string | null>(null);

  const {
    data: todayWorkout,
    isLoading: isTodayLoading,
    refetch: refetchToday,
    isRefetching: isTodayRefetching,
  } = useQuery({
    queryKey: ['todaysWorkout'],
    queryFn: () => api.getTodaysWorkout(),
  });

  const {
    data: stats,
    refetch: refetchStats,
    isRefetching: isStatsRefetching,
  } = useQuery({
    queryKey: ['dashboardStats'],
    queryFn: () => api.getDashboardStats(),
  });

  const {
    data: sessionPages,
    isLoading: isSessionsLoading,
    isError: isSessionsError,
    error: sessionsError,
    refetch: refetchSessions,
    isRefetching: isSessionsRefetching,
  } = useInfiniteQuery({
    queryKey: ['workoutSessions'],
    queryFn: ({ pageParam }) => api.getWorkoutSessionsPage(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, _all, lastParam) => (last.next ? lastParam + 1 : undefined),
  });
  const sessions = useMemo<WorkoutSession[]>(
    () => sessionPages?.pages.flatMap((p) => p.results) ?? [],
    [sessionPages]
  );

  const isRefreshing = isTodayRefetching || isSessionsRefetching || isStatsRefetching;

  const onRefresh = async () => {
    haptics.light();
    await Promise.all([refetchToday(), refetchSessions(), refetchStats()]);
  };

  const statusMutation = useMutation({
    mutationFn: (newStatus: 'COMPLETED' | 'REST' | 'SKIPPED' | 'CLEAR') =>
      api.updateCalendarDayStatus({ date: selectedDate, status: newStatus }),
    onSuccess: () => {
      haptics.success();
      invalidateWorkoutData(queryClient, selectedDate);
    },
    onError: (err) => {
      haptics.error();
      Alert.alert("Couldn't update status", extractErrorMessage(err));
    },
  });

  const [swapTarget, setSwapTarget] = useState<{ dayNumber: number; routineExerciseId: string } | null>(null);
  const swapMutation = useMutation({
    mutationFn: (payload: { day_number: number; routine_exercise_id: string; exercise_id: string }) =>
      api.swapExercise(payload),
    onSuccess: () => {
      haptics.success();
      invalidateWorkoutData(queryClient, selectedDate);
      setSwapTarget(null);
    },
    onError: (err) => {
      haptics.error();
      Alert.alert("Couldn't swap exercise", extractErrorMessage(err));
    },
  });

  const selectedDateSessions = useMemo(
    () => sessions.filter((s) => s.started_at && toDateKey(new Date(s.started_at)) === selectedDate),
    [sessions, selectedDate]
  );

  const selectedDayInfo = stats?.calendar_days?.[selectedDate];
  const [historyDaysCount, setHistoryDaysCount] = useState(5);

  const programStartDate = todayWorkout?.program?.start_date || stats?.journey?.start_date || null;
  const programDurationDays = todayWorkout?.program?.duration_days || stats?.journey?.program_length || 30;
  const currentProgramDay = todayWorkout?.program?.current_day || stats?.journey?.program_day || 1;
  const displayProgramDay = todayWorkout?.plan_state?.elapsed_calendar_days ?? currentProgramDay;
  const displayDurationDays = todayWorkout?.plan_state?.effective_duration_days ?? programDurationDays;
  const currentProgramDayDate = useMemo(
    () => getProgramDayDate(programStartDate, currentProgramDay),
    [programStartDate, currentProgramDay]
  );

  const { data: selectedDateWorkout } = useQuery({
    queryKey: ['workoutDay', selectedDate],
    queryFn: () => api.getWorkoutDay(selectedDate),
    enabled: Boolean(selectedDate),
  });

  const selectedDateProgramDay = useMemo(
    () =>
      selectedDateWorkout?.today?.day_number ??
      selectedDayInfo?.program_day?.day_number ??
      getDateProgramDayNumber(programStartDate, selectedDate, programDurationDays),
    [selectedDateWorkout, selectedDayInfo, programStartDate, selectedDate, programDurationDays]
  );

  const historyDailyLogs = useMemo(() => {
    const list = [];
    const today = new Date();
    for (let i = 0; i < historyDaysCount; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const k = toDateKey(d);
      const matchingSessions = sessions.filter((s) => s.started_at && toDateKey(new Date(s.started_at)) === k);
      const dayInfo = stats?.calendar_days?.[k];
      const programDayNum =
        dayInfo?.program_day?.day_number ?? getDateProgramDayNumber(programStartDate, k, programDurationDays);
      list.push({ dateKey: k, date: d, sessions: matchingSessions, dayInfo, programDayNum });
    }
    return list;
  }, [historyDaysCount, sessions, stats?.calendar_days, programStartDate, programDurationDays]);

  const weekSummary = useMemo(() => {
    const weekAgo = mountedAt - 7 * 86_400_000;
    const twoWeeksAgo = mountedAt - 14 * 86_400_000;
    const recent = sessions.filter((s) => s.started_at && new Date(s.started_at).getTime() >= weekAgo);
    const prior = sessions.filter(
      (s) => s.started_at && new Date(s.started_at).getTime() >= twoWeeksAgo && new Date(s.started_at).getTime() < weekAgo
    );
    const count = recent.length;
    const volume = recent.reduce((sum, s) => sum + (s.total_volume_kg || 0), 0);
    const minutes = Math.round(recent.reduce((sum, s) => sum + (s.duration_seconds || 0), 0) / 60);
    return {
      count,
      countDelta: count - prior.length,
      volume,
      volumeDelta: Math.round(volume - prior.reduce((sum, s) => sum + (s.total_volume_kg || 0), 0)),
      minutes,
      minutesDelta: minutes - Math.round(prior.reduce((sum, s) => sum + (s.duration_seconds || 0), 0) / 60),
    };
  }, [sessions, mountedAt]);

  const isTodayDate = selectedDate === todayKey;
  const today = isTodayDate ? todayWorkout?.today : selectedDateWorkout?.today ?? todayWorkout?.today;
  const routine = today?.routine_details;
  const exercises = routine?.exercises || [];

  const hasLoggedWorkoutOnSelectedDate = Boolean(
    selectedDayInfo?.has_workout ||
      selectedDayInfo?.status === 'COMPLETED' ||
      (selectedDayInfo as any)?.session_id ||
      selectedDateSessions.length > 0
  );

  const isDone = (today?.status === 'COMPLETED' && isTodayDate) || hasLoggedWorkoutOnSelectedDate;
  const completedSession =
    selectedDateSessions[0] || (today?.status === 'COMPLETED' ? (today as any)?.completed_session : null) || null;
  const completedSessionId =
    completedSession?.id ||
    (selectedDayInfo as any)?.session_id ||
    (today?.status === 'COMPLETED' ? (today as any)?.completed_session_id : null);
  const completedSessionTitle =
    completedSession?.title ||
    selectedDayInfo?.workout_title ||
    (today?.status === 'COMPLETED' ? routine?.name || today?.label : null) ||
    'Workout Session';

  if ((isTodayLoading || isSessionsLoading) && !todayWorkout && sessions.length === 0) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScreenSkeleton />
      </SafeAreaView>
    );
  }

  if (isSessionsError && !todayWorkout && sessions.length === 0) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ErrorState
          title="Couldn't load workouts"
          message={extractErrorMessage(sessionsError)}
          onRetry={onRefresh}
          retrying={isRefreshing}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomClearance }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            tintColor={colors.primaryLight}
            colors={[colors.primaryLight]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
        <ScreenHeader
          eyebrow="Training"
          title="Workouts"
          right={
            <PressableScale
              onPress={() => {
                if (!isDone && exercises.length > 0) {
                  router.push({ pathname: '/workout/log', params: { plan: '1' } });
                } else {
                  router.push('/workout/log');
                }
              }}
              style={styles.headerAddBtn}
              accessibilityLabel="Log a workout"
            >
              <Plus size={20} color="#FFFFFF" strokeWidth={2.6} />
            </PressableScale>
          }
        />

        <ResumeWorkoutBanner featured />

        <WorkoutSummaryTiles {...weekSummary} />

        <Animated.View entering={enter(1)} style={styles.linksRow}>
          <PressableScale
            haptic="selection"
            scaleTo={0.98}
            onPress={() => router.push('/plan')}
            style={styles.planCardHalf}
            accessibilityLabel="Open workout plan"
          >
            <View style={[styles.summaryIcon, { backgroundColor: colors.primarySurface }]}>
              <CalendarDays size={18} color={colors.primaryLight} />
            </View>
            <View style={styles.planText}>
              <Text style={styles.planTitle} numberOfLines={1}>
                {todayWorkout?.program?.name || 'Workout plan'}
              </Text>
              <Text style={styles.planMeta} numberOfLines={1}>
                {todayWorkout?.program
                  ? `Day ${displayProgramDay}/${displayDurationDays}${
                      currentProgramDayDate ? ` (${currentProgramDayDate.formattedShort})` : ''
                    }`
                  : 'Choose plan'}
              </Text>
            </View>
            <ChevronRight size={16} color={colors.textMuted} />
          </PressableScale>

          <PressableScale
            haptic="selection"
            scaleTo={0.98}
            onPress={() => router.push('/progress')}
            style={styles.planCardHalf}
            accessibilityLabel="Open progress & PRs"
          >
            <View style={[styles.summaryIcon, { backgroundColor: colors.amberGlow }]}>
              <Trophy size={18} color={colors.warning} />
            </View>
            <View style={styles.planText}>
              <Text style={styles.planTitle} numberOfLines={1}>
                Progress
              </Text>
              <Text style={styles.planMeta} numberOfLines={1}>
                PRs &amp; Trends
              </Text>
            </View>
            <ChevronRight size={16} color={colors.textMuted} />
          </PressableScale>
        </Animated.View>

        <Animated.View entering={enter(1)} style={styles.calendarContainer}>
          <WeekCalendar
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onOpenDayModal={setActiveDayModal}
            calendarDays={stats?.calendar_days}
            heatmap={stats?.activity_heatmap || {}}
            workoutsThisWeek={stats?.workouts_this_week}
            weeklyTarget={stats?.weekly_workouts_target}
          />
        </Animated.View>

        {selectedDate === todayKey ? (
          <TodaySessionCard
            today={today}
            selectedDayInfo={selectedDayInfo}
            completedSession={completedSession}
            completedSessionId={completedSessionId}
            completedSessionTitle={completedSessionTitle}
            isDone={isDone}
            hasActiveDraft={hasActiveDraft}
            exercises={exercises}
            onOpenDayOptions={() => setActiveDayModal(todayKey)}
            onViewSession={(id) => router.push(`/workout/${id}`)}
            onViewPlan={() => router.push('/plan')}
            onLogAnother={() =>
              router.push({ pathname: '/workout/log', params: isTodayDate ? undefined : { date: selectedDate } })
            }
            onStartOrResume={() =>
              router.push({
                pathname: '/workout/log',
                params: hasActiveDraft ? { resume: '1' } : { plan: '1' },
              })
            }
            onLogCustom={() => router.push('/workout/log')}
            onSwapExercise={(dayNumber, routineExerciseId) => setSwapTarget({ dayNumber, routineExerciseId })}
            onRevertExercise={(dayNumber, routineExerciseId, exerciseId) =>
              swapMutation.mutate({
                day_number: dayNumber,
                routine_exercise_id: routineExerciseId,
                exercise_id: exerciseId,
              })
            }
          />
        ) : (
          <SelectedDateCard
            selectedDate={selectedDate}
            todayKey={todayKey}
            selectedDateProgramDay={selectedDateProgramDay}
            selectedDateSessions={selectedDateSessions}
            selectedDayInfo={selectedDayInfo}
            statusPending={statusMutation.isPending}
            onSelectToday={() => setSelectedDate(todayKey)}
            onUpdateStatus={(newStatus) => statusMutation.mutate(newStatus)}
            onViewSession={(id) => router.push(`/workout/${id}`)}
            onLogForDate={(opts) =>
              router.push({
                pathname: '/workout/log',
                params: {
                  date: selectedDate,
                  ...(opts?.routineId
                    ? {
                        routineId: opts.routineId,
                        dayNumber: String(opts.dayNumber),
                      }
                    : {}),
                },
              })
            }
          />
        )}

        <Animated.View entering={enter(2)} style={styles.cardioSectionWrap}>
          <CardioSection />
        </Animated.View>

        <Animated.View entering={enter(2)}>
          <View style={styles.sectionHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitleInline}>Daily Activity &amp; Logs</Text>
              <Text style={styles.historySubhead}>
                Last {historyDaysCount} days · {formatDayLabel(shiftDateKey(todayKey, -(historyDaysCount - 1)))} to Today
              </Text>
            </View>
          </View>
        </Animated.View>

        {historyDailyLogs.map((item, i) => {
          const hasSession = item.sessions.length > 0;
          const status = item.dayInfo?.status;
          const logForDate = () =>
            router.push({
              pathname: '/workout/log',
              params: {
                date: item.dateKey,
                routineId: item.dayInfo?.program_day?.routine_id || undefined,
                dayNumber: item.dayInfo?.program_day?.day_number
                  ? String(item.dayInfo.program_day.day_number)
                  : undefined,
              },
            });

          return (
            <Animated.View key={item.dateKey} entering={enter(3 + Math.min(i, 5))}>
              {hasSession ? (
                item.sessions.map((session) => (
                  <SessionRow
                    key={session.id}
                    session={session}
                    programDayNum={item.programDayNum}
                    onPress={() => router.push(`/workout/${session.id}`)}
                  />
                ))
              ) : status === 'REST' ? (
                <RestDayRow
                  date={item.date}
                  dateKey={item.dateKey}
                  dayInfo={item.dayInfo}
                  programDayNum={item.programDayNum}
                  onPress={() => setActiveDayModal(item.dateKey)}
                />
              ) : status === 'SKIPPED' ? (
                <SkippedDayRow
                  date={item.date}
                  dateKey={item.dateKey}
                  dayInfo={item.dayInfo}
                  programDayNum={item.programDayNum}
                  onPress={() => setActiveDayModal(item.dateKey)}
                  onLogWorkout={logForDate}
                />
              ) : (
                <OpenDayRow
                  date={item.date}
                  dateKey={item.dateKey}
                  programDayNum={item.programDayNum}
                  onPress={() => setActiveDayModal(item.dateKey)}
                  onLogWorkout={logForDate}
                />
              )}
            </Animated.View>
          );
        })}

        <Animated.View entering={enter(3)} style={styles.historyActionsRow}>
          <Button
            title="View more history (+10 days)"
            variant="secondary"
            icon={<ChevronDown size={16} color={colors.textPrimary} />}
            iconPosition="right"
            onPress={() => {
              haptics.selection();
              setHistoryDaysCount((c) => c + 10);
            }}
            style={{ flex: 1 }}
          />
          {historyDaysCount > 5 && (
            <Button
              title="Show 5 days"
              variant="ghost"
              onPress={() => {
                haptics.selection();
                setHistoryDaysCount(5);
              }}
              style={{ marginLeft: spacing.xs }}
            />
          )}
        </Animated.View>
      </ScrollView>

      {activeDayModal && (
        <DayActionModal
          dateKey={activeDayModal}
          visible={!!activeDayModal}
          onClose={() => setActiveDayModal(null)}
          dayInfo={stats?.calendar_days?.[activeDayModal]}
          onStatusUpdated={() => {
            queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
            queryClient.invalidateQueries({ queryKey: ['workoutSessions'] });
            queryClient.invalidateQueries({ queryKey: ['todaysWorkout'] });
          }}
        />
      )}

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
    </SafeAreaView>
  );
}
