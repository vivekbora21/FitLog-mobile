import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, Alert } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Animated, {
  FadeInDown,
  FadeInRight,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  Flame,
  Dumbbell,
  Trophy,
  Droplet,
  Footprints,
  ChevronRight,
  Check,
  Plus,
  ClipboardCheck,
  Clock,
  Play,
  CheckCircle2,
  Moon,
} from 'lucide-react-native';
import { useAuth } from '../../src/providers/auth';
import { api, extractErrorMessage } from '../../src/api/client';
import {
  Card,
  MetricCard,
  Avatar,
  ProgressBar,
  ArcGauge,
  PressableScale,
  ScreenSkeleton,
  ErrorState,
  Stepper,
  WeekCalendar,
  DayActionModal,
  WaterCups,
  Button,
} from '../../src/components/ui';
import { useTabBarClearance } from '../../src/components/navigation/TabBar';
import { radius, spacing, makeStyles, useTheme } from '../../src/theme';
import { formatNumber, calculateMacroPercentage } from '../../src/types';
import { getGreeting, toDateKey } from '../../src/lib/format';
import { haptics } from '../../src/lib/haptics';
import { createIdempotencyKey } from '../../src/lib/id';
import { ResumeWorkoutBanner } from '../../src/features/workout/ResumeWorkoutBanner';
import { invalidateTrackingData } from '../../src/lib/queries';
import { getRoutineExerciseDisplayName } from '../../src/lib/workout';
import { useCalendar } from '../../src/providers/calendar';

const enter = (i: number) => FadeInDown.delay(80 + i * 70).duration(450);

export default function DashboardScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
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
  // Hooks must run unconditionally on every render — this one was previously
  // declared after the loading/error early returns below, so it ran on some
  // renders of this component instance but not others.
  const todayPrs = useMemo(() => {
    if (!prs || !Array.isArray(prs)) return [];
    return prs.filter((pr: any) => {
      if (!pr.achieved_at) return false;
      return toDateKey(new Date(pr.achieved_at)) === todayKey;
    });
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
    ? (todayCalendarDay?.exercises_count || routineDetails?.exercises?.length || 0)
    : (routineDetails?.exercises?.length || 0);

  const completedSessionId =
    (today as any)?.completed_session_id ||
    (today as any)?.completed_session?.id ||
    (todayCalendarDay as any)?.session_id ||
    null;

  const completedSessionTitle =
    todayCalendarDay?.workout_title ||
    ((today as any)?.completed_session_title) ||
    ((today as any)?.completed_session?.title) ||
    routineName;

  const completedVolumeKg =
    (today as any)?.completed_volume_kg ??
    todayCalendarDay?.volume_kg ??
    0;

  const completedDurationMin =
    (today as any)?.completed_duration_seconds != null
      ? Math.round((today as any).completed_duration_seconds / 60)
      : (todayCalendarDay?.duration_min ?? 0);

  const completedExerciseCount =
    (today as any)?.completed_exercise_count ??
    todayCalendarDay?.exercises_count ??
    exerciseCount;

  const journeyMode = stats?.journey?.mode || (user?.profile?.fitness_goal === 'FAT_LOSS' ? 'CUT' : (user?.profile?.fitness_goal === 'HYPERTROPHY' || user?.profile?.fitness_goal === 'STRENGTH') ? 'BULK' : 'CUT');
  const isBulk = journeyMode === 'BULK';
  const isCut = journeyMode === 'CUT';

  const calConsumed = nutrition?.calories_consumed || 0;
  const calTarget = nutrition?.calories_target || 0;
  const calPct = calculateMacroPercentage(calConsumed, calTarget);
  const calDiff = calConsumed - calTarget;
  const calRemaining = calTarget - calConsumed;

  const macros = [
    {
      label: 'Protein',
      consumed: nutrition?.protein_consumed || 0,
      target: nutrition?.protein_target || 0,
      color: colors.protein,
    },
    {
      label: 'Carbs',
      consumed: nutrition?.carbs_consumed || 0,
      target: nutrition?.carbs_target || 0,
      color: colors.carbs,
    },
    {
      label: 'Fat',
      consumed: nutrition?.fat_consumed || 0,
      target: nutrition?.fat_target || 0,
      color: colors.fat,
    },
  ];

  const waterMl = nutrition?.water_consumed_ml || 0;
  const waterCups = Math.round(waterMl / 250);
  const waterTargetCups = Math.round((nutrition?.water_target_ml || 2500) / 250);
  // Use the backend's own ml-based percent (adherence.water.percent) rather than
  // recomputing from rounded whole-cup counts, which can diverge sharply from the
  // real percentage (e.g. 600/2500ml is 24% backend-side but rounds to 2/10 = 20%
  // cups-side).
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
        {/* Header */}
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

        {/* Week strip */}
        <Animated.View entering={enter(0)}>
          <WeekCalendar
            selectedDate={selectedDate}
            onSelectDate={(key) => setSelectedDate(key)}
            onOpenDayModal={(key) => setActiveDayModal(key)}
            calendarDays={stats?.calendar_days}
            heatmap={heatmap}
            workoutsThisWeek={workoutsThisWeek}
            weeklyTarget={weeklyTarget}
          />
        </Animated.View>

        {/* Spotlight Today's Workout */}
        <Animated.View entering={enter(1)}>
          <View style={styles.spotCard}>
            <Image
              source={require('../../assets/mobile-card-wave.jpg')}
              style={styles.spotWaveBg}
              contentFit="cover"
            />
            <View style={styles.spotScrim} />
            <View style={styles.spotInner}>
              {isWorkoutDone ? (
                <>
                  <View style={styles.spotTopRow}>
                    <View style={styles.spotBadge}>
                      <Check size={11} color="#34D399" strokeWidth={3} />
                      <Text style={styles.spotBadgeText}>Session Completed</Text>
                    </View>
                    {todayPrs.length > 0 && (
                      <View style={styles.spotPrPill}>
                        <Trophy size={11} color="#FBBF24" />
                        <Text style={styles.spotPrPillText}>
                          {todayPrs.length === 1 ? 'New PR!' : `${todayPrs.length} PRs!`}
                        </Text>
                      </View>
                    )}
                  </View>

                  <PressableScale
                    onPress={() => router.push(completedSessionId ? `/workout/${completedSessionId}` : '/(tabs)/workouts')}
                    accessibilityLabel="View completed workout details"
                  >
                    <Text style={styles.spotTitle} numberOfLines={1}>
                      {completedSessionTitle || routineName}
                    </Text>
                    <Text style={styles.spotSub}>Completed today — session telemetry synced</Text>
                  </PressableScale>

                  <View style={styles.spotStatsRow}>
                    <View style={styles.spotStatTile}>
                      <Dumbbell size={13} color="#34D399" />
                      <Text style={styles.spotStatVal}>
                        {completedVolumeKg > 0 ? `${formatNumber(Math.round(completedVolumeKg))} kg` : 'Logged'}
                      </Text>
                      <Text style={styles.spotStatLbl}>VOLUME</Text>
                    </View>
                    <View style={styles.spotStatTile}>
                      <Clock size={13} color="#38BDF8" />
                      <Text style={styles.spotStatVal}>
                        {completedDurationMin > 0 ? `${completedDurationMin}m` : 'Done'}
                      </Text>
                      <Text style={styles.spotStatLbl}>DURATION</Text>
                    </View>
                    <View style={styles.spotStatTile}>
                      <CheckCircle2 size={13} color="#34D399" />
                      <Text style={styles.spotStatVal}>
                        {completedExerciseCount > 0 ? completedExerciseCount : 'Done'}
                      </Text>
                      <Text style={styles.spotStatLbl}>EXERCISES</Text>
                    </View>
                  </View>

                  {todayPrs.length > 0 && (
                    <View style={styles.spotPrBanner}>
                      <Trophy size={13} color="#FBBF24" />
                      <Text style={styles.spotPrBannerText} numberOfLines={1}>
                        {todayPrs.length === 1
                          ? `New PR: ${todayPrs[0].exercise} (${todayPrs[0].max_weight_kg} kg)`
                          : `${todayPrs.length} Personal Records set today!`}
                      </Text>
                    </View>
                  )}

                  <View style={styles.spotActions}>
                    <Button
                      title="View session details"
                      variant="primary"
                      icon={<ChevronRight size={16} color="#FFFFFF" />}
                      iconPosition="right"
                      onPress={() => router.push(completedSessionId ? `/workout/${completedSessionId}` : '/(tabs)/workouts')}
                    />
                    <PressableScale
                      haptic="selection"
                      onPress={() => router.push('/workout/log')}
                      style={styles.spotSecondaryBtn}
                    >
                      <Plus size={14} color="#CBD5E1" />
                      <Text style={styles.spotSecondaryText}>Log another workout</Text>
                    </PressableScale>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.spotTopRow}>
                    <View style={styles.spotBadge}>
                      <Text style={styles.spotBadgeText}>
                        {exerciseCount > 0 ? "● Today's Session" : 'Rest & Recovery'}
                      </Text>
                    </View>
                    {exerciseCount > 0 ? (
                      <Text style={styles.spotMeta}>{exerciseCount} exercises</Text>
                    ) : (
                      <Moon size={16} color="#A78BFA" />
                    )}
                  </View>

                  <PressableScale
                    onPress={() => router.navigate('/(tabs)/workouts')}
                    accessibilityLabel="View today's workout plan"
                  >
                    <Text style={styles.spotTitle} numberOfLines={1}>
                      {routineName}
                    </Text>
                    <Text style={styles.spotSub} numberOfLines={1}>
                      {exerciseCount > 0
                        ? `${today?.label || 'Scheduled progression'} · Ready when you are`
                        : 'Recovery day — prioritize hydration & protein'}
                    </Text>
                  </PressableScale>

                  {routineDetails?.exercises && exerciseCount > 0 && (
                    <View style={styles.spotChipRow}>
                      {routineDetails.exercises.slice(0, 3).map((ex, idx) => {
                        const displayName = getRoutineExerciseDisplayName(ex);
                        const isSwapped = !!ex.swap;
                        return (
                          <View key={ex.id || idx} style={styles.spotChip}>
                            <Text style={styles.spotChipText} numberOfLines={1}>
                              {displayName}
                            </Text>
                            {isSwapped && (
                              <View style={styles.swappedBadge}>
                                <Text style={styles.swappedBadgeText}>Swapped</Text>
                              </View>
                            )}
                          </View>
                        );
                      })}
                      {exerciseCount > 3 && (
                        <View style={[styles.spotChip, styles.spotChipMore]}>
                          <Text style={styles.spotChipMoreText}>+{exerciseCount - 3} more</Text>
                        </View>
                      )}
                    </View>
                  )}

                  <View style={styles.spotActions}>
                    {exerciseCount > 0 ? (
                      <>
                        <Button
                          title="Start Workout"
                          variant="primary"
                          icon={<Play size={15} color="#FFFFFF" fill="#FFFFFF" />}
                          iconPosition="left"
                          onPress={() =>
                            router.push({
                              pathname: '/workout/log',
                              params: { plan: '1' },
                            })
                          }
                        />
                        <View style={styles.spotQuickRow}>
                          <PressableScale
                            haptic="selection"
                            onPress={() => router.push('/workout/log')}
                            style={styles.spotQuickBtn}
                            accessibilityLabel="Log a different or custom workout"
                          >
                            <Plus size={13} color="#34D399" strokeWidth={2.4} />
                            <Text style={styles.spotQuickBtnText}>Different workout</Text>
                          </PressableScale>
                          <PressableScale
                            haptic="selection"
                            onPress={() => router.navigate('/(tabs)/workouts')}
                            style={styles.spotQuickBtn}
                            accessibilityLabel="View full workout plan"
                          >
                            <Text style={styles.spotQuickBtnText}>View in plan</Text>
                            <ChevronRight size={13} color="#CBD5E1" strokeWidth={2} />
                          </PressableScale>
                        </View>
                      </>
                    ) : (
                      <PressableScale
                        haptic="selection"
                        onPress={() => router.push('/workout/log')}
                        style={styles.spotSecondaryBtn}
                      >
                        <Plus size={15} color="#34D399" />
                        <Text style={styles.spotSecondaryText}>Log custom workout</Text>
                      </PressableScale>
                    )}
                  </View>
                </>
              )}
            </View>
          </View>
        </Animated.View>

        {/* Quick actions */}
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

        {/* Fuel & Macros cockpit */}
        <Animated.View entering={enter(3)}>
          <Card
            elevated
            onPress={() => router.navigate('/(tabs)/nutrition')}
            accessibilityHint="Opens nutrition details"
            style={styles.heroCard}
          >
            <View style={styles.fuelHeaderRow}>
              <Text style={styles.fuelTitle}>Fuel &amp; Macros</Text>
              <Text style={styles.fuelEatenPill}>
                {formatNumber(calConsumed)} / {formatNumber(calTarget)} kcal
              </Text>
            </View>
            <View style={styles.heroRow}>
              <ArcGauge
                percentage={isBulk && calConsumed >= calTarget ? 100 : Math.min(100, Math.max(0, calPct))}
                size={128}
                strokeWidth={11}
                arcAngle={220}
                color={isBulk ? (calConsumed >= calTarget ? colors.success : colors.amber) : isCut && calDiff > 0 ? colors.warning : colors.primaryLight}
                gradientTo={isBulk ? (calConsumed >= calTarget ? colors.cyan : colors.primaryLight) : isCut && calDiff > 0 ? colors.rose : colors.cyan}
                delay={250}
              >
                <View style={styles.dashboardArcCenter}>
                  <View
                    style={[
                      styles.dashboardArcIconWrap,
                      {
                        backgroundColor: isBulk
                          ? `${colors.amber}18`
                          : isCut && calDiff > 0
                          ? `${colors.rose}18`
                          : `${colors.primaryLight}18`,
                      },
                    ]}
                  >
                    {isBulk ? (
                      <Dumbbell size={11} color={calConsumed >= calTarget ? colors.success : colors.amber} />
                    ) : (
                      <Flame size={11} color={isCut && calDiff > 0 ? colors.rose : colors.primaryLight} />
                    )}
                  </View>
                  <Text
                    style={[
                      styles.ringValue,
                      isBulk && calConsumed >= calTarget && { color: colors.success },
                      isCut && calDiff > 0 && { color: colors.warning },
                    ]}
                  >
                    {isBulk
                      ? (calConsumed >= calTarget ? (calDiff > 0 ? `+${formatNumber(calDiff)}` : 'Hit!') : formatNumber(Math.max(0, calRemaining)))
                      : formatNumber(Math.abs(calRemaining))}
                  </Text>
                  <Text
                    style={[
                      styles.ringLabel,
                      isBulk && calConsumed >= calTarget && { color: colors.success },
                      isCut && calDiff > 0 && { color: colors.warning },
                    ]}
                  >
                    {isBulk
                      ? (calConsumed >= calTarget ? 'surplus met!' : 'kcal needed')
                      : (calRemaining >= 0 ? 'kcal left' : 'kcal over')}
                  </Text>
                </View>
              </ArcGauge>

              <View style={styles.macroCol}>
                {macros.map((m, i) => (
                  <View key={m.label} style={styles.macroItem}>
                    <View style={styles.macroTextRow}>
                      <Text style={styles.macroLabel}>{m.label}</Text>
                      <Text style={styles.macroValue}>
                        {formatNumber(m.consumed)}
                        <Text style={styles.macroTarget}>/{formatNumber(m.target)}g</Text>
                      </Text>
                    </View>
                    <ProgressBar
                      percentage={calculateMacroPercentage(m.consumed, m.target)}
                      color={m.color}
                      height={6}
                      delay={350 + i * 90}
                    />
                  </View>
                ))}
              </View>
            </View>
            <View style={styles.heroFooter}>
              <Text style={styles.heroFooterText}>
                {formatNumber(calConsumed)} of {isBulk ? `min ${formatNumber(calTarget)}` : isCut ? `max ${formatNumber(calTarget)}` : formatNumber(calTarget)} kcal eaten
              </Text>
              <ChevronRight size={16} color={colors.textMuted} />
            </View>
          </Card>
        </Animated.View>

        {/* Water + steps */}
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
            percentage={dailyLog?.steps != null ? Math.min(100, Math.round(stats?.adherence?.steps?.percent ?? ((steps / (stats?.adherence?.steps?.target || 10000)) * 100))) : 0}
            accentColor={colors.amber}
            delay={600}
            icon={<Footprints size={14} color={colors.amber} />}
            onPress={() => router.push('/checkin')}
            accessibilityHint="Opens the daily check-in to log steps and sleep"
            footer={<Text style={styles.metricFooterHint}>Tap to log steps & sleep</Text>}
          />
        </Animated.View>

        {/* PRs */}
        {prs.length > 0 && (
          <Animated.View entering={enter(5)}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitleInline}>Recent PRs</Text>
              <PressableScale haptic="selection" onPress={() => router.push('/progress')}>
                <Text style={styles.sectionAction}>All records →</Text>
              </PressableScale>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.prScroll}
              style={styles.prScrollOuter}
              snapToInterval={172}
              decelerationRate="fast"
            >
              {prs.slice(0, 8).map((pr, idx) => (
                <Animated.View
                  key={`${pr.exercise}-${idx}`}
                  entering={FadeInRight.delay(100 + idx * 70).duration(380).springify().damping(12)}
                  style={styles.prCard}
                >
                  <View style={styles.prIcon}>
                    <Trophy size={16} color={colors.warning} />
                  </View>
                  <Text style={styles.prExercise} numberOfLines={2}>
                    {pr.exercise}
                  </Text>
                  <Text style={styles.prWeight}>
                    {pr.max_weight_kg}
                    <Text style={styles.prUnit}> kg × {pr.reps}</Text>
                  </Text>
                  <Text style={styles.prSub}>e1RM {Math.round(pr.estimated_1rm)} kg</Text>
                </Animated.View>
              ))}
            </ScrollView>
          </Animated.View>
        )}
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

function StreakBadge({ streakDays }: { streakDays: number }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const scale = useSharedValue(0.8);
  const prevStreak = useRef(streakDays);

  useEffect(() => {
    // Initial bounce animation on mount
    scale.set(
      withSequence(
        withSpring(1.15, { damping: 8, stiffness: 280 }),
        withSpring(1, { damping: 12, stiffness: 220 })
      )
    );
  }, [scale]);

  useEffect(() => {
    if (streakDays > prevStreak.current) {
      haptics.success();
      scale.set(withSequence(withTiming(1.3, { duration: 140 }), withSpring(1, { damping: 10 })));
    }
    prevStreak.current = streakDays;
  }, [streakDays, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      entering={ZoomIn.duration(420).springify().damping(12)}
      style={[styles.streakBadge, animatedStyle]}
      accessible
      accessibilityLabel={`${streakDays} day streak`}
    >
      <Flame size={18} color={colors.warning} fill={colors.warning} />
      <Text style={styles.streakValue}>{streakDays}</Text>
    </Animated.View>
  );
}

function QuickAction({ icon, label, onPress }: { icon: React.ReactNode; label: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <PressableScale onPress={onPress} style={styles.quickAction} accessibilityLabel={label}>
      <View style={styles.quickIcon}>{icon}</View>
      <Text style={styles.quickLabel}>{label}</Text>
    </PressableScale>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  quickAction: {
    width: '23%',
    alignItems: 'center',
    gap: 6,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  metricFooter: {
    marginTop: spacing.sm,
    alignItems: 'flex-start',
  },
  metricFooterHint: {
    marginTop: spacing.sm,
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '600',
  },
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
  },
  headerText: {
    flex: 1,
  },
  greetingEyebrow: {
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  greeting: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.5,
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    borderRadius: radius.full,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    gap: 6,
  },
  streakValue: {
    color: colors.warning,
    fontWeight: '800',
    fontSize: 16,
  },
  weekCard: {
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  weekHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  weekTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  weekCount: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  weekCountStrong: {
    color: colors.primaryLight,
    fontWeight: '800',
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dayCol: {
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  dayLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
  },
  dayLabelToday: {
    color: colors.primaryLight,
  },
  dayDot: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDotActive: {
    backgroundColor: colors.primaryLight,
  },
  dayDotToday: {
    borderWidth: 1.5,
    borderColor: colors.primaryLight,
    backgroundColor: colors.primarySurface,
  },
  dayNum: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  dayNumToday: {
    color: colors.primaryLight,
  },
  heroCard: {
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  fuelHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  fuelTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.2,
  },
  fuelEatenPill: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primaryLight,
    fontVariant: ['tabular-nums'],
  },
  spotCard: {
    position: 'relative',
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.32)',
    marginBottom: spacing.md,
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 5,
  },
  spotWaveBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.72,
  },
  spotScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(11, 17, 32, 0.36)',
  },
  spotInner: {
    padding: spacing.lg,
  },
  spotTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  spotBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.35)',
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  spotBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: '#34D399',
  },
  spotMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
  },
  spotTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  spotSub: {
    fontSize: 12.5,
    color: '#CBD5E1',
    marginTop: 3,
  },
  spotChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: spacing.md,
  },
  spotChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 9,
    paddingVertical: 5,
    paddingHorizontal: 9,
    maxWidth: '65%',
  },
  spotChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#E2E8F0',
  },
  spotChipMore: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(52, 211, 153, 0.3)',
  },
  spotChipMoreText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#34D399',
  },
  spotActions: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  spotQuickRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  spotQuickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  spotQuickBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#CBD5E1',
  },
  spotSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  spotSecondaryText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#E2E8F0',
  },
  spotStatsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: spacing.md,
  },
  spotStatTile: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: radius.md,
    paddingVertical: 9,
    paddingHorizontal: 4,
  },
  spotStatVal: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  spotStatLbl: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#94A3B8',
    marginTop: 2,
    letterSpacing: 0.4,
  },
  spotPrPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(251, 191, 36, 0.16)',
    borderRadius: radius.full,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  spotPrPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FBBF24',
  },
  spotPrBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(251, 191, 36, 0.14)',
    borderRadius: radius.md,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginTop: spacing.sm,
  },
  spotPrBannerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FBBF24',
    flex: 1,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  dashboardArcCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dashboardArcIconWrap: {
    width: 22,
    height: 22,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  ringValue: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.textPrimary,
    letterSpacing: -0.5,
  },
  ringLabel: {
    fontSize: 10,
    color: colors.textSecondary,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  macroCol: {
    flex: 1,
    gap: spacing.md,
  },
  macroItem: {
    gap: 6,
  },
  macroTextRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  macroLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  macroValue: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  macroTarget: {
    fontSize: 11,
    fontWeight: '500',
    color: colors.textMuted,
  },
  heroFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  heroFooterText: {
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
    marginTop: spacing.lg,
    letterSpacing: -0.3,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  sectionAction: {
    fontSize: 13,
    color: colors.primaryLight,
    fontWeight: '700',
  },
  sectionTitleInline: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  sectionMeta: {
    fontSize: 12,
    color: colors.textMuted,
    fontWeight: '600',
  },
  todayCard: {
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  completedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: `${colors.success}18`,
    borderWidth: 1,
    borderColor: `${colors.success}40`,
  },
  completedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.success,
  },
  completedStatsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  completedStatTile: {
    flex: 1,
    backgroundColor: colors.surfaceHover,
    borderRadius: radius.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completedStatValue: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
    marginTop: 4,
    textAlign: 'center',
  },
  completedStatLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
    marginTop: 2,
  },
  prCelebrationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    backgroundColor: `${colors.amber}18`,
    borderRadius: radius.md,
    paddingVertical: 8,
    paddingHorizontal: spacing.md,
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: `${colors.amber}40`,
  },
  prCelebrationText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.amber,
    flex: 1,
  },
  todayActionContainer: {
    marginTop: spacing.md,
  },
  todaySecondaryActionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  todayQuickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceHover,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  todayQuickBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  todayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  workoutIconBox: {
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  workoutIconDone: {
    backgroundColor: colors.primaryLight,
  },
  workoutInfo: {
    flex: 1,
  },
  workoutName: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  workoutDetails: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 3,
  },
  chevronCircle: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: colors.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
    marginTop: spacing.md,
  },
  exerciseChip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.full,
    paddingVertical: 5,
    paddingHorizontal: spacing.md,
    maxWidth: '65%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  exerciseChipDone: {
    borderColor: colors.primaryGlow,
    backgroundColor: colors.primarySurface,
  },
  exerciseChipText: {
    fontSize: 12,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  exerciseChipTextDone: {
    color: colors.primaryLight,
  },
  swappedBadge: {
    marginLeft: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radius.sm,
    backgroundColor: colors.amberGlow,
  },
  swappedBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.amber,
  },
  exerciseChipMore: {
    backgroundColor: colors.primarySurface,
    borderColor: colors.borderGlow,
  },
  exerciseChipMoreText: {
    fontSize: 12,
    color: colors.primaryLight,
    fontWeight: '800',
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  prScrollOuter: {
    marginHorizontal: -spacing.lg,
  },
  prScroll: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  prCard: {
    width: 160,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  prIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.md,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  prExercise: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
    minHeight: 34,
  },
  prWeight: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  prUnit: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  prSub: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
    fontWeight: '600',
  },
}));
