import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { ClipboardCheck, Droplet, Dumbbell, Footprints, Plus } from 'lucide-react-native';
import { useAuth } from '../../src/providers/auth';
import { api, extractErrorMessage } from '../../src/api/client';
import {
  Avatar,
  ErrorState,
  MetricCard,
  PressableScale,
  ScreenSkeleton,
  Stepper,
  WaterCups,
} from '../../src/components/ui';
import { DayActionModal, WeekCalendar } from '../../src/features/calendar';
import { useTabBarClearance } from '../../src/components/navigation/TabBar';
import { spacing, useTheme } from '../../src/theme';
import { calculateMacroPercentage, formatNumber } from '../../src/types';
import { getGreeting, toDateKey } from '../../src/lib/format';
import { haptics } from '../../src/lib/haptics';
import { createIdempotencyKey } from '../../src/lib/id';
import { ResumeWorkoutBanner } from '../../src/features/workout/ResumeWorkoutBanner';
import { invalidateTrackingData } from '../../src/lib/queries';
import { useCalendar } from '../../src/providers/calendar';
import { useDashboardStyles } from '../../src/features/dashboard/dashboard.styles';
import { DashboardSpotlightCard } from '../../src/features/dashboard/DashboardSpotlightCard';
import { FuelMacrosCard } from '../../src/features/dashboard/FuelMacrosCard';
import { QuickAction, RecentPrsStrip, StreakBadge } from '../../src/features/dashboard/DashboardWidgets';

const enter = (i: number) => FadeInDown.delay(80 + i * 70).duration(450);

export default function DashboardScreen() {
  const { colors } = useTheme();
  const styles = useDashboardStyles();
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const bottomClearance = useTabBarClearance();
  const { selectedDate, setSelectedDate } = useCalendar();

  const {
    data: stats,
    isLoading: isStatsLoading,
    isError: isStatsError,
    error: statsError,
    refetch: refetchStats,
    isRefetching: isStatsRefetching,
  } = useQuery({
    queryKey: ['dashboardStats'],
    queryFn: () => api.getDashboardStats(),
  });

  const {
    data: todayWorkout,
    refetch: refetchWorkout,
    isRefetching: isWorkoutRefetching,
  } = useQuery({
    queryKey: ['todaysWorkout'],
    queryFn: () => api.getTodaysWorkout(),
  });

  const isRefreshing = isStatsRefetching || isWorkoutRefetching;

  const onRefresh = async () => {
    haptics.light();
    await Promise.all([refetchStats(), refetchWorkout()]);
  };

  const todayKey = toDateKey(new Date());

  const waterMutation = useMutation({
    mutationFn: (ml: number) => api.updateWater(todayKey, ml, createIdempotencyKey()),
    onSuccess: () => invalidateTrackingData(queryClient),
    onError: (err) => {
      haptics.error();
      Alert.alert("Couldn't update water", extractErrorMessage(err));
    },
  });

  const [activeDayModal, setActiveDayModal] = useState<string | null>(null);

  const prs = useMemo(() => stats?.recent_prs || [], [stats?.recent_prs]);
  const todayPrs = useMemo(() => {
    if (!prs || !Array.isArray(prs)) return [];
    return prs.filter((pr: any) => pr.achieved_at && toDateKey(new Date(pr.achieved_at)) === todayKey);
  }, [prs, todayKey]);

  if (isStatsLoading && !stats) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScreenSkeleton />
      </SafeAreaView>
    );
  }

  if (isStatsError && !stats) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ErrorState
          title="Unable to load dashboard"
          message={extractErrorMessage(statsError)}
          onRetry={onRefresh}
          retrying={isRefreshing}
        />
      </SafeAreaView>
    );
  }

  const nutrition = stats?.nutrition;
  const journey = stats?.journey;
  const dailyLog = stats?.daily_log;
  const heatmap = stats?.activity_heatmap || {};

  const todayCalendarDay = stats?.calendar_days?.[todayKey];
  const today = todayWorkout?.today;
  const routineDetails = today?.routine_details;
  const hasWorkoutToday = Boolean(
    todayCalendarDay?.has_workout ||
      todayCalendarDay?.status === 'COMPLETED' ||
      (todayCalendarDay as any)?.session_id ||
      today?.status === 'COMPLETED'
  );
  const isWorkoutDone = hasWorkoutToday || today?.status === 'COMPLETED';
  const routineName =
    (isWorkoutDone ? todayCalendarDay?.workout_title : null) ||
    routineDetails?.name ||
    today?.label ||
    'Active Rest & Recovery';
  const exerciseCount = isWorkoutDone
    ? todayCalendarDay?.exercises_count || routineDetails?.exercises?.length || 0
    : routineDetails?.exercises?.length || 0;

  const completedSessionId =
    (today as any)?.completed_session_id ||
    (today as any)?.completed_session?.id ||
    (todayCalendarDay as any)?.session_id ||
    null;

  const completedSessionTitle =
    todayCalendarDay?.workout_title ||
    (today as any)?.completed_session_title ||
    (today as any)?.completed_session?.title ||
    routineName;

  const completedVolumeKg = (today as any)?.completed_volume_kg ?? todayCalendarDay?.volume_kg ?? 0;
  const completedDurationMin =
    (today as any)?.completed_duration_seconds != null
      ? Math.round((today as any).completed_duration_seconds / 60)
      : todayCalendarDay?.duration_min ?? 0;
  const completedExerciseCount =
    (today as any)?.completed_exercise_count ?? todayCalendarDay?.exercises_count ?? exerciseCount;

  const journeyMode =
    stats?.journey?.mode ||
    (user?.profile?.fitness_goal === 'FAT_LOSS'
      ? 'CUT'
      : user?.profile?.fitness_goal === 'HYPERTROPHY' || user?.profile?.fitness_goal === 'STRENGTH'
        ? 'BULK'
        : 'CUT');
  const isBulk = journeyMode === 'BULK';
  const isCut = journeyMode === 'CUT';

  const calConsumed = nutrition?.calories_consumed || 0;
  const calTarget = nutrition?.calories_target || 0;
  const calPct = calculateMacroPercentage(calConsumed, calTarget);
  const calDiff = calConsumed - calTarget;
  const calRemaining = calTarget - calConsumed;

  const macros = [
    { label: 'Protein', consumed: nutrition?.protein_consumed || 0, target: nutrition?.protein_target || 0, color: colors.protein },
    { label: 'Carbs', consumed: nutrition?.carbs_consumed || 0, target: nutrition?.carbs_target || 0, color: colors.carbs },
    { label: 'Fat', consumed: nutrition?.fat_consumed || 0, target: nutrition?.fat_target || 0, color: colors.fat },
  ];

  const waterMl = nutrition?.water_consumed_ml || 0;
  const waterCups = Math.round(waterMl / 250);
  const waterTargetCups = Math.round((nutrition?.water_target_ml || 2500) / 250);
  const waterPct = stats?.adherence?.water?.percent ?? calculateMacroPercentage(waterCups, waterTargetCups);
  const steps = dailyLog?.steps || 0;

  const workoutsThisWeek = stats?.workouts_this_week ?? 0;
  const weeklyTarget = stats?.weekly_workouts_target ?? journey?.weekly_workouts_target ?? 4;

  const displayName = user?.first_name || user?.username || 'Athlete';
  const journeyProgressPct =
    typeof journey?.program_completion_percent === 'number'
      ? Math.min(100, Math.max(0, Math.round(journey.program_completion_percent)))
      : journey?.program_length && journey?.program_day
        ? Math.min(100, Math.max(0, Math.round((journey.program_day / journey.program_length) * 100)))
        : undefined;
  const greetingEyebrowText =
    journey?.program_day && journey?.program_length
      ? `${getGreeting()} · Day ${journey.program_day}/${journey.program_length}`
      : getGreeting();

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
        <Animated.View entering={FadeInDown.duration(400)} style={styles.header}>
          <PressableScale
            haptic="selection"
            onPress={() => router.navigate('/(tabs)/profile')}
            accessibilityLabel="Open profile"
            style={styles.headerLeft}
          >
            <Avatar
              name={user?.full_name || displayName}
              imageUrl={user?.avatar_url}
              size={46}
              progressPct={journeyProgressPct}
            />
            <View style={styles.headerText}>
              <Text style={styles.greetingEyebrow}>{greetingEyebrowText}</Text>
              <Text style={styles.greeting} numberOfLines={1}>
                {displayName}
              </Text>
            </View>
          </PressableScale>
          <StreakBadge streakDays={stats?.streak_days ?? 0} />
        </Animated.View>

        <ResumeWorkoutBanner />

        <Animated.View entering={enter(0)}>
          <WeekCalendar
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onOpenDayModal={setActiveDayModal}
            calendarDays={stats?.calendar_days}
            heatmap={heatmap}
            workoutsThisWeek={workoutsThisWeek}
            weeklyTarget={weeklyTarget}
          />
        </Animated.View>

        <DashboardSpotlightCard
          isWorkoutDone={isWorkoutDone}
          todayPrs={todayPrs}
          routineName={routineName}
          dayLabel={today?.label}
          exerciseCount={exerciseCount}
          exercises={routineDetails?.exercises}
          completedSessionTitle={completedSessionTitle}
          completedVolumeKg={completedVolumeKg}
          completedDurationMin={completedDurationMin}
          completedExerciseCount={completedExerciseCount}
          onViewCompleted={() => router.push(completedSessionId ? `/workout/${completedSessionId}` : '/(tabs)/workouts')}
          onLogAnother={() => router.push('/workout/log')}
          onViewPlanTab={() => router.navigate('/(tabs)/workouts')}
          onStartWorkout={() => router.push({ pathname: '/workout/log', params: { plan: '1' } })}
          onLogCustom={() => router.push('/workout/log')}
        />

        <Animated.View entering={enter(2)} style={styles.quickRow}>
          <QuickAction
            icon={<Plus size={18} color={colors.primaryLight} />}
            label="Log food"
            onPress={() => router.push({ pathname: '/meal/add', params: { date: todayKey } })}
          />
          <QuickAction
            icon={<Dumbbell size={18} color={colors.cyan} />}
            label="Custom lift"
            onPress={() =>
              router.push({
                pathname: '/workout/log',
                params: exerciseCount > 0 && !isWorkoutDone ? { plan: '1' } : {},
              })
            }
          />
          <QuickAction
            icon={<ClipboardCheck size={18} color={colors.amber} />}
            label="Check-in"
            onPress={() => router.push('/checkin')}
          />
          <QuickAction
            icon={<Droplet size={18} color={colors.blue} />}
            label="+250ml"
            onPress={() => waterMutation.mutate(waterMl + 250)}
          />
        </Animated.View>

        <FuelMacrosCard
          calConsumed={calConsumed}
          calTarget={calTarget}
          calPct={calPct}
          calDiff={calDiff}
          calRemaining={calRemaining}
          isBulk={isBulk}
          isCut={isCut}
          macros={macros}
          onPress={() => router.navigate('/(tabs)/nutrition')}
        />

        <Animated.View entering={enter(3)} style={styles.metricsGrid}>
          <MetricCard
            label="Water"
            value={`${waterCups}`}
            target={`${waterTargetCups} cups`}
            percentage={waterPct}
            accentColor={colors.blue}
            delay={500}
            icon={<Droplet size={14} color={colors.blue} />}
            footer={
              <View style={styles.metricFooter}>
                <WaterCups
                  cups={waterCups}
                  targetCups={waterTargetCups}
                  maxDisplay={8}
                  size="sm"
                  accentColor={colors.blue}
                />
                <View style={{ marginTop: spacing.sm }}>
                  <Stepper
                    label="a cup of water"
                    accentColor={colors.blue}
                    disabled={waterMutation.isPending}
                    canDecrement={waterMl > 0}
                    onDecrement={() => waterMutation.mutate(Math.max(0, waterMl - 250))}
                    onIncrement={() => waterMutation.mutate(waterMl + 250)}
                  />
                </View>
              </View>
            }
          />
          <MetricCard
            label="Steps"
            value={dailyLog?.steps != null ? formatNumber(steps) : 'Not logged'}
            target={stats?.adherence?.steps?.target ? `${formatNumber(stats.adherence.steps.target)}` : '10k'}
            percentage={
              dailyLog?.steps != null
                ? Math.min(100, Math.round(stats?.adherence?.steps?.percent ?? (steps / (stats?.adherence?.steps?.target || 10000)) * 100))
                : 0
            }
            accentColor={colors.amber}
            delay={600}
            icon={<Footprints size={14} color={colors.amber} />}
            onPress={() => router.push('/checkin')}
            accessibilityHint="Opens the daily check-in to log steps and sleep"
            footer={<Text style={styles.metricFooterHint}>Tap to log steps &amp; sleep</Text>}
          />
        </Animated.View>

        <RecentPrsStrip prs={prs} onOpenProgress={() => router.push('/progress')} />
      </ScrollView>

      {activeDayModal && (
        <DayActionModal
          visible={!!activeDayModal}
          dateKey={activeDayModal}
          dayInfo={stats?.calendar_days ? stats.calendar_days[activeDayModal] : null}
          onClose={() => setActiveDayModal(null)}
        />
      )}
    </SafeAreaView>
  );
}
