import React from 'react';
import { View, Text } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Dumbbell,
  Moon,
  Play,
  Plus,
  Trophy,
} from 'lucide-react-native';
import { Button, HeroBanner, PressableScale } from '../../components/ui';
import { getRoutineExerciseDisplayName } from '../../lib/workout';
import { formatNumber } from '../../types';
import type { RoutineExercise } from '../../types';
import { useTheme } from '../../theme';
import { useDashboardStyles } from './dashboard.styles';

interface DashboardSpotlightCardProps {
  isWorkoutDone: boolean;
  todayPrs: any[];
  routineName: string;
  dayLabel?: string | null;
  exerciseCount: number;
  exercises?: RoutineExercise[];
  completedSessionTitle: string;
  completedVolumeKg: number;
  completedDurationMin: number;
  completedExerciseCount: number;
  onViewCompleted: () => void;
  onLogAnother: () => void;
  onViewPlanTab: () => void;
  onStartWorkout: () => void;
  onLogCustom: () => void;
}

export function DashboardSpotlightCard({
  isWorkoutDone,
  todayPrs,
  routineName,
  dayLabel,
  exerciseCount,
  exercises,
  completedSessionTitle,
  completedVolumeKg,
  completedDurationMin,
  completedExerciseCount,
  onViewCompleted,
  onLogAnother,
  onViewPlanTab,
  onStartWorkout,
  onLogCustom,
}: DashboardSpotlightCardProps) {
  const { colors } = useTheme();
  const styles = useDashboardStyles();

  return (
    <Animated.View entering={FadeInDown.delay(150).duration(450)}>
      <HeroBanner waveOpacity={0.72} style={styles.spotCard} contentStyle={styles.spotInner}>
        {isWorkoutDone ? (
          <>
            <View style={styles.spotTopRow}>
              <View style={styles.spotBadge}>
                <Check size={11} color={colors.heroEmerald} strokeWidth={3} />
                <Text style={styles.spotBadgeText}>Session Completed</Text>
              </View>
              {todayPrs.length > 0 && (
                <View style={styles.spotPrPill}>
                  <Trophy size={11} color={colors.heroAmber} />
                  <Text style={styles.spotPrPillText}>
                    {todayPrs.length === 1 ? 'New PR!' : `${todayPrs.length} PRs!`}
                  </Text>
                </View>
              )}
            </View>

            <PressableScale onPress={onViewCompleted} accessibilityLabel="View completed workout details">
              <Text style={styles.spotTitle} numberOfLines={1}>
                {completedSessionTitle || routineName}
              </Text>
              <Text style={styles.spotSub}>Completed today — session telemetry synced</Text>
            </PressableScale>

            <View style={styles.spotStatsRow}>
              <View style={styles.spotStatTile}>
                <Dumbbell size={13} color={colors.heroEmerald} />
                <Text style={styles.spotStatVal}>
                  {completedVolumeKg > 0 ? `${formatNumber(Math.round(completedVolumeKg))} kg` : 'Logged'}
                </Text>
                <Text style={styles.spotStatLbl}>VOLUME</Text>
              </View>
              <View style={styles.spotStatTile}>
                <Clock size={13} color={colors.heroCyan} />
                <Text style={styles.spotStatVal}>
                  {completedDurationMin > 0 ? `${completedDurationMin}m` : 'Done'}
                </Text>
                <Text style={styles.spotStatLbl}>DURATION</Text>
              </View>
              <View style={styles.spotStatTile}>
                <CheckCircle2 size={13} color={colors.heroEmerald} />
                <Text style={styles.spotStatVal}>
                  {completedExerciseCount > 0 ? completedExerciseCount : 'Done'}
                </Text>
                <Text style={styles.spotStatLbl}>EXERCISES</Text>
              </View>
            </View>

            {todayPrs.length > 0 && (
              <View style={styles.spotPrBanner}>
                <Trophy size={13} color={colors.heroAmber} />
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
                onPress={onViewCompleted}
              />
              <PressableScale haptic="selection" onPress={onLogAnother} style={styles.spotSecondaryBtn}>
                <Plus size={14} color={colors.heroTextSecondary} />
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
                <Moon size={16} color={colors.heroCyan} />
              )}
            </View>

            <PressableScale onPress={onViewPlanTab} accessibilityLabel="View today's workout plan">
              <Text style={styles.spotTitle} numberOfLines={1}>
                {routineName}
              </Text>
              <Text style={styles.spotSub} numberOfLines={1}>
                {exerciseCount > 0
                  ? `${dayLabel || 'Scheduled progression'} · Ready when you are`
                  : 'Recovery day — prioritize hydration & protein'}
              </Text>
            </PressableScale>

            {exercises && exerciseCount > 0 && (
              <View style={styles.spotChipRow}>
                {exercises.slice(0, 3).map((ex, idx) => {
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
                    onPress={onStartWorkout}
                  />
                  <View style={styles.spotQuickRow}>
                    <PressableScale
                      haptic="selection"
                      onPress={onLogCustom}
                      style={styles.spotQuickBtn}
                      accessibilityLabel="Log a different or custom workout"
                    >
                      <Plus size={13} color={colors.heroEmerald} strokeWidth={2.4} />
                      <Text style={styles.spotQuickBtnText}>Different workout</Text>
                    </PressableScale>
                    <PressableScale
                      haptic="selection"
                      onPress={onViewPlanTab}
                      style={styles.spotQuickBtn}
                      accessibilityLabel="View full workout plan"
                    >
                      <Text style={styles.spotQuickBtnText}>View in plan</Text>
                      <ChevronRight size={13} color={colors.heroTextSecondary} strokeWidth={2} />
                    </PressableScale>
                  </View>
                </>
              ) : (
                <PressableScale haptic="selection" onPress={onLogCustom} style={styles.spotSecondaryBtn}>
                  <Plus size={15} color={colors.heroEmerald} />
                  <Text style={styles.spotSecondaryText}>Log custom workout</Text>
                </PressableScale>
              )}
            </View>
          </>
        )}
      </HeroBanner>
    </Animated.View>
  );
}
