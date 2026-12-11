import React, { useState } from 'react';
import { View, Text } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Dumbbell,
  Moon,
  Plus,
  Repeat,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
} from 'lucide-react-native';
import { Badge, Button, Card, PressableScale } from '../../components/ui';
import { formatDuration, formatRest, formatVolume } from '../../lib/format';
import { getRoutineExerciseDisplayName, type NormalizedWorkoutDay } from '../../lib/workout';
import { spacing, useTheme } from '../../theme';
import type { CalendarDayInfo, ProgramDay, RoutineExercise, WorkoutSession } from '../../types';
import { useWorkoutsStyles } from './workouts.styles';

const COLLAPSED_EXERCISES = 3;

function AnimatedChevron({ expanded, color }: { expanded: boolean; color: string }) {
  const rotation = useSharedValue(expanded ? 180 : 0);
  React.useEffect(() => {
    rotation.set(withTiming(expanded ? 180 : 0, { duration: 250, easing: Easing.out(Easing.cubic) }));
  }, [expanded, rotation]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  return (
    <Animated.View style={animatedStyle}>
      <ChevronDown size={16} color={color} />
    </Animated.View>
  );
}

interface TodaySessionCardProps {
  today?: ProgramDay | NormalizedWorkoutDay | null;
  selectedDayInfo?: CalendarDayInfo;
  completedSession: WorkoutSession | null;
  completedSessionId: string | null;
  completedSessionTitle: string;
  isDone: boolean;
  hasActiveDraft: boolean;
  exercises: RoutineExercise[];
  onOpenDayOptions: () => void;
  onViewSession: (id: string) => void;
  onViewPlan: () => void;
  onLogAnother: () => void;
  onStartOrResume: () => void;
  onLogCustom: () => void;
  onSwapExercise: (dayNumber: number, routineExerciseId: string) => void;
  onRevertExercise: (dayNumber: number, routineExerciseId: string, exerciseId: string) => void;
}

export function TodaySessionCard({
  today,
  selectedDayInfo,
  completedSession,
  completedSessionId,
  completedSessionTitle,
  isDone,
  hasActiveDraft,
  exercises,
  onOpenDayOptions,
  onViewSession,
  onViewPlan,
  onLogAnother,
  onStartOrResume,
  onLogCustom,
  onSwapExercise,
  onRevertExercise,
}: TodaySessionCardProps) {
  const { colors } = useTheme();
  const styles = useWorkoutsStyles();
  const [showAllExercises, setShowAllExercises] = useState(false);

  const routine = today?.routine_details;
  const visibleExercises = showAllExercises ? exercises : exercises.slice(0, COLLAPSED_EXERCISES);
  const hiddenCount = exercises.length - COLLAPSED_EXERCISES;

  return (
    <Animated.View entering={FadeInDown.delay(120).duration(420)}>
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitleInline}>Today&apos;s session</Text>
        <PressableScale
          haptic="selection"
          onPress={onOpenDayOptions}
          style={styles.dayOptionsBtn}
          accessibilityLabel="Manage today's schedule and status"
        >
          <SlidersHorizontal size={13} color={colors.primaryLight} />
          <Text style={styles.dayOptionsBtnText}>Day options</Text>
        </PressableScale>
      </View>

      <Card elevated highlighted={!isDone && exercises.length > 0} style={styles.todayCard}>
        <View style={styles.todayHeader}>
          <View style={styles.routineCol}>
            <Badge
              label={isDone ? 'Completed' : today?.status || (exercises.length ? 'Scheduled' : 'Rest')}
              tone={isDone ? 'emerald' : exercises.length ? 'cyan' : 'slate'}
            />
            <Text style={styles.routineTitle} numberOfLines={2}>
              {isDone ? completedSessionTitle : routine?.name || today?.label || 'Rest Day / Recovery'}
            </Text>
            {isDone ? (
              <Text style={styles.routineMeta}>
                {[
                  formatDuration(
                    completedSession?.duration_seconds ||
                      (selectedDayInfo?.duration_min ? selectedDayInfo.duration_min * 60 : null)
                  ),
                  completedSession?.total_volume_kg
                    ? formatVolume(completedSession.total_volume_kg)
                    : selectedDayInfo?.volume_kg
                      ? formatVolume(selectedDayInfo.volume_kg)
                      : null,
                  completedSession?.total_calories ? `${completedSession.total_calories} kcal` : null,
                  completedSession?.exercises?.length || selectedDayInfo?.exercises_count || exercises.length
                    ? `${completedSession?.exercises?.length || selectedDayInfo?.exercises_count || exercises.length} exercises logged`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Completed — great work!'}
              </Text>
            ) : exercises.length > 0 ? (
              <Text style={styles.routineMeta}>
                {exercises.length} exercises ·{' '}
                {exercises.reduce((n, ex) => n + (ex.target_sets || 0), 0)} total sets
              </Text>
            ) : null}
          </View>
          <View style={[styles.iconCircle, isDone && styles.iconCircleDone]}>
            {isDone ? (
              <Check size={22} color={colors.textInverse} strokeWidth={3} />
            ) : exercises.length ? (
              <Dumbbell size={22} color={colors.primaryLight} />
            ) : (
              <Moon size={22} color={colors.textSecondary} />
            )}
          </View>
        </View>

        {exercises.length > 0 ? (
          <Animated.View layout={LinearTransition.duration(250)} style={styles.exerciseList}>
            {visibleExercises.map((ex, index) => {
              const displayName = getRoutineExerciseDisplayName(ex);
              const isSwapped = !!ex.swap;
              return (
                <Animated.View
                  key={ex.id || index}
                  entering={FadeInDown.duration(250)}
                  style={[
                    styles.exerciseItem,
                    index < visibleExercises.length - 1 && styles.exerciseItemDivider,
                  ]}
                >
                  <View style={[styles.exerciseIndexBadge, isDone && styles.exerciseIndexDone]}>
                    {isDone ? (
                      <Check size={12} color={colors.primaryLight} strokeWidth={3} />
                    ) : (
                      <Text style={styles.exerciseIndexText}>{index + 1}</Text>
                    )}
                  </View>
                  <View style={styles.exerciseNameCol}>
                    <Text style={styles.exerciseNameText} numberOfLines={2}>
                      {displayName}
                    </Text>
                    <Text style={styles.exerciseDetailText} numberOfLines={1}>
                      {formatRest(ex.rest_seconds)} rest between sets
                    </Text>
                    {isSwapped && <Text style={styles.swappedTag}>Swapped</Text>}
                  </View>
                  <View style={styles.setsPill}>
                    <Text style={styles.setsPillText}>
                      {ex.target_sets} × {ex.target_reps}
                    </Text>
                  </View>
                  {!isDone && today?.day_number != null && (
                    <View style={styles.exerciseActionsInline}>
                      <PressableScale
                        haptic="selection"
                        onPress={() => onSwapExercise(today.day_number, ex.id)}
                        style={styles.exerciseSwapBtn}
                        accessibilityLabel={`Swap ${displayName}`}
                      >
                        <Repeat size={14} color={colors.primaryLight} />
                      </PressableScale>
                      {isSwapped && (
                        <PressableScale
                          haptic="selection"
                          onPress={() => onRevertExercise(today.day_number, ex.id, ex.exercise)}
                          style={styles.exerciseRevertBtn}
                          accessibilityLabel={`Revert ${displayName} to recommended exercise`}
                        >
                          <RotateCcw size={13} color={colors.textMuted} />
                        </PressableScale>
                      )}
                    </View>
                  )}
                </Animated.View>
              );
            })}

            {hiddenCount > 0 && (
              <PressableScale
                haptic="selection"
                onPress={() => setShowAllExercises((v) => !v)}
                style={styles.showMoreBtn}
                accessibilityLabel={
                  showAllExercises ? 'Show fewer exercises' : `Show ${hiddenCount} more exercises`
                }
              >
                <Text style={styles.showMoreText}>
                  {showAllExercises ? 'Show less' : `Show ${hiddenCount} more`}
                </Text>
                <AnimatedChevron expanded={showAllExercises} color={colors.primaryLight} />
              </PressableScale>
            )}
          </Animated.View>
        ) : (
          <Text style={styles.restDayText}>
            No lifting scheduled today. Focus on mobility, hydration and sleep — recovery is where the gains happen.
          </Text>
        )}

        {isDone ? (
          <>
            {completedSessionId ? (
              <Button
                title="View session details"
                icon={<ChevronRight size={18} color="#FFFFFF" />}
                iconPosition="right"
                onPress={() => onViewSession(completedSessionId)}
                style={styles.todayAction}
              />
            ) : (
              <Button
                title="View in plan"
                icon={<ChevronRight size={18} color="#FFFFFF" />}
                iconPosition="right"
                onPress={onViewPlan}
                style={styles.todayAction}
              />
            )}
            <Button
              title="Log another workout"
              variant="secondary"
              icon={<Plus size={16} color={colors.textPrimary} />}
              iconPosition="left"
              onPress={onLogAnother}
              style={{ marginTop: spacing.sm }}
            />
          </>
        ) : exercises.length > 0 ? (
          <>
            <Button
              title={hasActiveDraft ? 'Resume workout' : 'Start workout'}
              icon={<Dumbbell size={18} color="#FFFFFF" />}
              iconPosition="left"
              onPress={onStartOrResume}
              style={styles.todayAction}
            />
            <View style={styles.todayQuickActionsRow}>
              <PressableScale
                haptic="selection"
                onPress={onLogCustom}
                style={styles.todayQuickActionBtn}
                accessibilityLabel="Log a different or custom workout"
              >
                <Plus size={14} color={colors.primaryLight} strokeWidth={2.4} />
                <Text style={styles.todayQuickActionBtnText}>Different workout</Text>
              </PressableScale>

              <PressableScale
                haptic="selection"
                onPress={onOpenDayOptions}
                style={styles.todayQuickActionBtn}
                accessibilityLabel="Skip workout or mark rest day"
              >
                <SkipForward size={14} color={colors.amber} strokeWidth={2.4} />
                <Text style={styles.todayQuickActionBtnText}>Skip / Rest day</Text>
              </PressableScale>
            </View>
          </>
        ) : (
          <Button
            title="Log a workout"
            variant="secondary"
            icon={<Plus size={18} color={colors.textPrimary} />}
            iconPosition="left"
            onPress={onLogAnother}
            style={styles.todayAction}
          />
        )}
      </Card>
    </Animated.View>
  );
}
