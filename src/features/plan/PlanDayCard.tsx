import React from 'react';
import { View, Text } from 'react-native';
import {
  CalendarDays,
  ChevronRight,
  ChevronDown,
  Dumbbell,
  SlidersHorizontal,
  Check,
  Moon,
  FastForward,
  RotateCcw,
  Repeat,
  Clock,
  Layers,
  Plus,
} from 'lucide-react-native';
import { Badge, Button, Card, PressableScale, SnapStatusButton } from '../../components/ui';
import { useTheme } from '../../theme';
import { formatDuration, formatVolume } from '../../lib/format';
import { getRoutineExerciseDisplayName } from '../../lib/workout';
import type { CalendarDayInfo, ProgramDay, RoutineExercise } from '../../types';
import { usePlanStyles } from './plan.styles';

function plannedLoad(ex: RoutineExercise) {
  const raw = ex as any;
  return ex.progression?.recommended_weight_kg ?? ex.suggested_weight_kg ?? raw.suggestedWeight ?? null;
}

function dayTone(day: ProgramDay, currentDay: number) {
  if (day.status === 'COMPLETED') return { label: 'Completed', tone: 'emerald' as const };
  if (day.status === 'REST') return { label: 'Rest Day', tone: 'cyan' as const };
  if (day.status === 'MISSED') return { label: 'Skipped', tone: 'amber' as const };
  if (day.day_number === currentDay) return { label: 'Today', tone: 'cyan' as const };
  return { label: 'Upcoming', tone: 'slate' as const };
}

function PrescribedExerciseCard({
  exercise,
  index,
  onSwap,
  onRevert,
}: {
  exercise: RoutineExercise;
  index: number;
  onSwap?: () => void;
  onRevert?: () => void;
}) {
  const { colors } = useTheme();
  const styles = usePlanStyles();
  const raw = exercise as any;
  const load = plannedLoad(exercise);
  const displayName = getRoutineExerciseDisplayName(exercise);
  const isSwapped = !!exercise.swap;
  const muscleFocus = isSwapped
    ? exercise.swap?.primary_muscle || exercise.focus
    : exercise.focus || exercise.primary_muscle || raw.muscle;
  const targetSets = exercise.target_sets ?? raw.targetSets ?? '--';
  const targetReps = exercise.target_reps ?? raw.targetReps ?? '--';
  const restSeconds = exercise.rest_seconds ?? raw.restSeconds ?? 90;

  return (
    <View style={styles.exerciseCard}>
      <View style={styles.exerciseCardHeader}>
        <View style={styles.exerciseHeaderLeft}>
          <View style={styles.exerciseIndexBadge}>
            <Text style={styles.exerciseIndexBadgeText}>{index + 1}</Text>
          </View>
          <View style={styles.exerciseTitleCol}>
            <View style={styles.exerciseNameRow}>
              <Text style={styles.exerciseName} numberOfLines={2}>
                {displayName}
              </Text>
              {isSwapped && <Badge label="Swapped" tone="amber" />}
            </View>
            {muscleFocus ? <Text style={styles.exerciseMuscle}>{muscleFocus}</Text> : null}
          </View>
        </View>
      </View>

      <View style={styles.statGrid}>
        <View style={styles.statBox}>
          <Text style={styles.statBoxLabel}>SETS</Text>
          <Text style={styles.statBoxValue}>{targetSets}</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statBoxLabel}>REPS</Text>
          <Text style={styles.statBoxValue}>{targetReps}</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statBoxLabel}>REST</Text>
          <Text style={styles.statBoxValue}>{restSeconds}s</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statBoxLabel}>LOAD</Text>
          <Text style={styles.statBoxValue}>{load ? `${load} kg` : '--'}</Text>
        </View>
      </View>

      {(onSwap || onRevert) && (exercise.target_rpe || exercise.notes) ? (
        <View style={styles.exerciseDetailsRow}>
          {exercise.target_rpe ? (
            <View style={styles.rpePill}>
              <Text style={styles.rpePillText}>Target RPE {exercise.target_rpe}</Text>
            </View>
          ) : null}
          {exercise.notes ? (
            <Text style={styles.exerciseCoachingNote} numberOfLines={2}>
              {exercise.notes}
            </Text>
          ) : null}
        </View>
      ) : null}

      {onSwap ? (
        <View style={styles.exerciseCardFooter}>
          <PressableScale
            haptic="selection"
            onPress={onSwap}
            style={styles.swapActionBtn}
            accessibilityLabel={`Swap ${displayName}`}
          >
            <Repeat size={13} color={colors.primaryLight} strokeWidth={2.4} />
            <Text style={styles.swapActionBtnText}>Swap exercise</Text>
          </PressableScale>

          {isSwapped && onRevert ? (
            <PressableScale
              haptic="selection"
              onPress={onRevert}
              style={styles.revertActionBtn}
              accessibilityLabel={`Revert ${displayName} to recommended exercise`}
            >
              <RotateCcw size={13} color={colors.textMuted} strokeWidth={2.2} />
              <Text style={styles.revertActionBtnText}>Revert to original</Text>
            </PressableScale>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

interface PlanDayCardProps {
  shownDay: number;
  currentDay: number;
  day?: ProgramDay;
  matchingCalendarDay: CalendarDayInfo | null;
  selectedDayDate: { formattedShort: string; formattedFull: string } | null;
  planDayDate: string | null;
  todayKey: string;
  workoutTitle: string;
  workoutTemplateLabel: string | null;
  displayedDayStatus?: string;
  isMissedOrSkipped: boolean;
  showMissedExercises: boolean;
  onToggleMissedExercises: () => void;
  exercises: RoutineExercise[];
  payloadExercises: any[];
  completedSessionId: string | null;
  completedSessionTitle: string;
  completedDurationSeconds: number | null;
  completedVolumeKg: number | null;
  completedExerciseCount: number;
  completedExercises: any[];
  statusPending: boolean;
  onUpdateStatus: (status: 'COMPLETED' | 'MISSED' | 'UPCOMING' | 'REST') => void;
  onOpenDayModal: (dateKey: string) => void;
  onOpenEditDayModal: () => void;
  onLogWorkout: () => void;
  onViewSession: (sessionId: string) => void;
  onSwapTarget: (routineExerciseId: string) => void;
  onRevertSwap: (routineExerciseId: string, exerciseId: string) => void;
}

export function PlanDayCard({
  shownDay,
  currentDay,
  day,
  matchingCalendarDay,
  selectedDayDate,
  planDayDate,
  todayKey,
  workoutTitle,
  workoutTemplateLabel,
  displayedDayStatus,
  isMissedOrSkipped,
  showMissedExercises,
  onToggleMissedExercises,
  exercises,
  payloadExercises,
  completedSessionId,
  completedSessionTitle,
  completedDurationSeconds,
  completedVolumeKg,
  completedExerciseCount,
  completedExercises,
  statusPending,
  onUpdateStatus,
  onOpenDayModal,
  onOpenEditDayModal,
  onLogWorkout,
  onViewSession,
  onSwapTarget,
  onRevertSwap,
}: PlanDayCardProps) {
  const { colors } = useTheme();
  const styles = usePlanStyles();
  const routine = day?.routine_details;

  return (
    <Card elevated highlighted={shownDay === currentDay} style={styles.dayCard}>
      {isMissedOrSkipped ? (
        <View style={styles.missedCalendarCard}>
          <View style={styles.missedCardHeader}>
            <View style={styles.missedCol}>
              <View style={styles.badgeRow}>
                <Badge label="Skipped Day" tone="amber" />
                <Text style={styles.dayNumber}>
                  Day {shownDay}
                  {selectedDayDate ? ` · ${selectedDayDate.formattedFull}` : ''}
                </Text>
              </View>

              <Text style={styles.missedTitle}>{workoutTitle || 'Skipped Training'}</Text>

              <Text style={styles.missedMeta}>
                {matchingCalendarDay?.notes ||
                  routine?.description ||
                  'Scheduled workout was skipped. No training session was recorded for this day. You can catch up and log this workout, mark as rest, or update status.'}
              </Text>
            </View>

            <View style={styles.missedIconCircle}>
              <FastForward size={22} color={colors.warning} />
            </View>
          </View>

          <View style={styles.statusRow}>
            <SnapStatusButton
              label="Done"
              icon={<Check size={14} color={colors.textSecondary} />}
              active={false}
              activeColor={colors.primaryLight}
              activeBackground={colors.primarySurface}
              onPress={() => onUpdateStatus('COMPLETED')}
              disabled={statusPending}
            />
            <SnapStatusButton
              label="Rest"
              icon={
                <Moon
                  size={14}
                  color={displayedDayStatus === 'REST' ? colors.cyan : colors.textSecondary}
                />
              }
              active={displayedDayStatus === 'REST'}
              activeColor={colors.cyan}
              activeBackground={colors.cyanGlow}
              onPress={() => onUpdateStatus('REST')}
              disabled={statusPending}
            />
            <SnapStatusButton
              label="Skip"
              icon={
                <FastForward
                  size={14}
                  color={displayedDayStatus === 'MISSED' ? colors.warning : colors.textSecondary}
                />
              }
              active={displayedDayStatus === 'MISSED'}
              activeColor={colors.warning}
              activeBackground={colors.amberGlow}
              onPress={() => onUpdateStatus('MISSED')}
              disabled={statusPending}
            />
            <SnapStatusButton
              icon={<RotateCcw size={13} color={colors.textMuted} />}
              flex={0.5}
              onPress={() => onUpdateStatus('UPCOMING')}
              disabled={statusPending}
              accessibilityLabel="Reset status to upcoming"
            />
          </View>

          <Button
            title={`Log workout for ${selectedDayDate ? selectedDayDate.formattedShort : `Day ${shownDay}`}`}
            icon={<Plus size={18} color="#FFFFFF" />}
            iconPosition="left"
            onPress={onLogWorkout}
            style={styles.dayAction}
          />

          <PressableScale
            haptic="selection"
            onPress={() => onOpenDayModal(planDayDate || todayKey)}
            style={styles.dayOptionsBtn}
            accessibilityLabel="Open calendar day options"
          >
            <SlidersHorizontal size={14} color={colors.primaryLight} />
            <Text style={styles.dayOptionsBtnText}>More day options</Text>
          </PressableScale>

          {(exercises.length > 0 || payloadExercises.length > 0) && (
            <View style={styles.missedExercisesSection}>
              <PressableScale
                haptic="selection"
                onPress={onToggleMissedExercises}
                style={styles.missedExercisesToggle}
                accessibilityLabel={
                  showMissedExercises ? 'Hide scheduled exercises' : 'View scheduled exercises'
                }
              >
                <View style={styles.missedToggleLeft}>
                  <Dumbbell size={15} color={colors.textSecondary} />
                  <Text style={styles.missedToggleText}>
                    Scheduled Routine ({exercises.length || payloadExercises.length} movements)
                  </Text>
                </View>
                <ChevronDown
                  size={16}
                  color={colors.textSecondary}
                  style={{
                    transform: [{ rotate: showMissedExercises ? '180deg' : '0deg' }],
                  }}
                />
              </PressableScale>

              {showMissedExercises && (
                <View style={styles.missedExercisesList}>
                  {exercises.map((ex, i) => (
                    <PrescribedExerciseCard key={ex.id || i} exercise={ex} index={i} />
                  ))}
                </View>
              )}
            </View>
          )}
        </View>
      ) : (
        <>
          <View style={styles.dayHeaderRow}>
            {day ? (
              <Badge
                label={
                  displayedDayStatus === 'COMPLETED'
                    ? 'Completed'
                    : dayTone(day, currentDay).label + (day.is_optional ? ' · Optional' : '')
                }
                tone={displayedDayStatus === 'COMPLETED' ? 'emerald' : dayTone(day, currentDay).tone}
              />
            ) : null}
            <Text style={styles.dayNumber}>
              Day {shownDay}
              {selectedDayDate ? ` · ${selectedDayDate.formattedFull}` : ''}
            </Text>
          </View>

          <Text style={styles.dayTitle}>{workoutTitle}</Text>
          {workoutTemplateLabel ? (
            <Text style={styles.templateLabel}>{workoutTemplateLabel}</Text>
          ) : null}

          {selectedDayDate ? (
            <PressableScale
              haptic="selection"
              onPress={() => onOpenDayModal(planDayDate || todayKey)}
              style={styles.datePillRow}
              accessibilityLabel="Open calendar day options"
            >
              <CalendarDays size={13} color={colors.primaryLight} />
              <Text style={styles.datePillText}>
                Calendar Date: {selectedDayDate.formattedFull}
                {shownDay === currentDay ? ' (Today)' : ''}
              </Text>
              <ChevronRight size={13} color={colors.primaryLight} />
            </PressableScale>
          ) : null}

          {displayedDayStatus === 'COMPLETED' ? (
            <>
              <View style={styles.completedSessionHero}>
                <View style={styles.completedHeroHeader}>
                  <View style={styles.completedHeroIcon}>
                    <Check size={18} color={colors.success} strokeWidth={3} />
                  </View>
                  <View style={styles.completedHeroTitleCol}>
                    <Text style={styles.completedHeroEyebrow}>Workout Completed</Text>
                    <Text style={styles.completedHeroTitle}>{completedSessionTitle}</Text>
                  </View>
                </View>

                <View style={styles.completedHeroStatsRow}>
                  {completedDurationSeconds ? (
                    <View style={styles.completedStatPill}>
                      <Clock size={12} color={colors.textSecondary} />
                      <Text style={styles.completedStatText}>
                        {formatDuration(completedDurationSeconds)}
                      </Text>
                    </View>
                  ) : null}
                  {completedVolumeKg ? (
                    <View style={styles.completedStatPill}>
                      <Layers size={12} color={colors.cyan} />
                      <Text style={styles.completedStatText}>
                        {formatVolume(completedVolumeKg)}
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.completedStatPill}>
                    <Dumbbell size={12} color={colors.primaryLight} />
                    <Text style={styles.completedStatText}>
                      {completedExercises.length || completedExerciseCount} exercises logged
                    </Text>
                  </View>
                </View>

                {completedSessionId ? (
                  <PressableScale
                    haptic="selection"
                    onPress={() => onViewSession(completedSessionId)}
                    style={styles.viewSessionBtn}
                    accessibilityLabel="View workout session details"
                  >
                    <Text style={styles.viewSessionBtnText}>View session details</Text>
                    <ChevronRight size={15} color={colors.primaryLight} />
                  </PressableScale>
                ) : null}
              </View>

              {completedExercises.length > 0 && (
                <View style={styles.completedExercisesSection}>
                  <View style={styles.exerciseSectionHeader}>
                    <Text style={styles.exerciseSectionTitle}>Completed Exercises</Text>
                    <Text style={styles.exerciseSectionCount}>
                      {completedExercises.length} movements
                    </Text>
                  </View>

                  {completedExercises.map((ex: any, i: number) => {
                    const sets = ex.sets || [];
                    const maxWeight = Math.max(...sets.map((s: any) => s.weight_kg || 0), 0);
                    const exName = ex.exercise_name || ex.exercise?.name || 'Exercise';
                    const muscle = ex.primary_muscle || ex.exercise?.primary_muscle?.name;

                    return (
                      <View key={ex.id || i} style={styles.completedExerciseCard}>
                        <View style={styles.completedExerciseHeader}>
                          <View style={styles.exerciseHeaderLeft}>
                            <View style={styles.completedIndexBadge}>
                              <Check size={12} color={colors.success} strokeWidth={3} />
                            </View>
                            <View style={styles.exerciseTitleCol}>
                              <Text style={styles.exerciseName} numberOfLines={2}>
                                {exName}
                              </Text>
                              {muscle ? <Text style={styles.exerciseMuscle}>{muscle}</Text> : null}
                            </View>
                          </View>
                          <View style={styles.completedSummaryBadge}>
                            <Text style={styles.completedSummaryBadgeText}>
                              {sets.length} {sets.length === 1 ? 'set' : 'sets'}
                              {maxWeight > 0 ? ` · ${maxWeight} kg` : ''}
                            </Text>
                          </View>
                        </View>

                        {sets.length > 0 ? (
                          <View style={styles.completedSetsTable}>
                            <View style={styles.setsTableHeader}>
                              <Text style={[styles.setsTableColHeader, { flex: 0.8 }]}>SET</Text>
                              <Text style={[styles.setsTableColHeader, { flex: 1.4 }]}>LOAD</Text>
                              <Text style={[styles.setsTableColHeader, { flex: 1.2 }]}>REPS</Text>
                              <Text style={[styles.setsTableColHeader, { flex: 0.9 }]}>RPE</Text>
                            </View>
                            {sets.map((s: any, sIdx: number) => {
                              const loadText =
                                s.weight_kg > 0
                                  ? `${s.weight_kg} kg`
                                  : s.duration_seconds
                                    ? formatDuration(s.duration_seconds)
                                    : 'Bodyweight';
                              const repsText =
                                s.reps > 0
                                  ? `${s.reps} reps`
                                  : s.distance_km
                                    ? `${s.distance_km} km`
                                    : s.duration_seconds
                                      ? s.intensity || 'Completed'
                                      : '--';
                              const rpeText = s.rpe != null ? `@${s.rpe}` : '--';

                              return (
                                <View key={s.id || sIdx} style={styles.setsTableRow}>
                                  <Text style={[styles.setsTableCell, styles.setNumberText, { flex: 0.8 }]}>
                                    {s.set_number || sIdx + 1}
                                  </Text>
                                  <Text style={[styles.setsTableCell, styles.setValueText, { flex: 1.4 }]}>
                                    {loadText}
                                  </Text>
                                  <Text style={[styles.setsTableCell, styles.setValueText, { flex: 1.2 }]}>
                                    {repsText}
                                  </Text>
                                  <Text style={[styles.setsTableCell, styles.setMutedText, { flex: 0.9 }]}>
                                    {rpeText}
                                  </Text>
                                </View>
                              );
                            })}
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              )}
            </>
          ) : (
            <>
              {routine?.description ? <Text style={styles.dayDesc}>{routine.description}</Text> : null}

              {(exercises.length > 0 || payloadExercises.length > 0) && (
                <View style={styles.exerciseSectionHeader}>
                  <Text style={styles.exerciseSectionTitle}>Prescribed Exercises</Text>
                  <Text style={styles.exerciseSectionCount}>
                    {exercises.length || payloadExercises.length} movements
                  </Text>
                </View>
              )}

              <PressableScale
                haptic="selection"
                onPress={onOpenEditDayModal}
                style={styles.editDayBtn}
                accessibilityLabel="Edit this day's workout"
              >
                <SlidersHorizontal size={13} color={colors.primaryLight} strokeWidth={2.4} />
                <Text style={styles.editDayBtnText}>Edit this day&apos;s workout</Text>
              </PressableScale>

              {exercises.map((ex, i) => (
                <PrescribedExerciseCard
                  key={ex.id || i}
                  exercise={ex}
                  index={i}
                  onSwap={() => onSwapTarget(ex.id)}
                  onRevert={() => onRevertSwap(ex.id, ex.exercise)}
                />
              ))}

              {payloadExercises.map((ex, i) => (
                <View key={i} style={styles.exerciseCard}>
                  <View style={styles.exerciseCardHeader}>
                    <View style={styles.exerciseHeaderLeft}>
                      <View style={styles.exerciseIndexBadge}>
                        <Text style={styles.exerciseIndexBadgeText}>{i + 1}</Text>
                      </View>
                      <View style={styles.exerciseTitleCol}>
                        <View style={styles.exerciseNameRow}>
                          <Text style={styles.exerciseName} numberOfLines={2}>
                            {ex.exercise_name || ex.name || 'Exercise'}
                          </Text>
                          {ex.is_cardio && <Badge label="Cardio" tone="amber" />}
                        </View>
                      </View>
                    </View>
                  </View>

                  <View style={styles.statGrid}>
                    <View style={styles.statBox}>
                      <Text style={styles.statBoxLabel}>SETS</Text>
                      <Text style={styles.statBoxValue}>{ex.sets ?? ex.target_sets ?? '--'}</Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={styles.statBoxLabel}>REPS</Text>
                      <Text style={styles.statBoxValue}>{ex.reps ?? ex.target_reps ?? '--'}</Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={styles.statBoxLabel}>REST</Text>
                      <Text style={styles.statBoxValue}>
                        {ex.rest_seconds ? `${ex.rest_seconds}s` : '--'}
                      </Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={styles.statBoxLabel}>RPE</Text>
                      <Text style={styles.statBoxValue}>{ex.rpe != null ? String(ex.rpe) : '--'}</Text>
                    </View>
                  </View>

                  {ex.progression_rule ? (
                    <View style={styles.exerciseDetailsRow}>
                      <Text style={styles.exerciseCoachingNote} numberOfLines={2}>
                        {ex.progression_rule}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ))}

              {exercises.length === 0 && payloadExercises.length === 0 && (
                <View style={styles.restDayCard}>
                  <View style={styles.restDayIconWrap}>
                    <Moon size={28} color={colors.cyan} strokeWidth={2.4} />
                  </View>
                  <Text style={styles.restDayTitle}>Rest &amp; Active Recovery</Text>
                  <Text style={styles.restDayDesc}>
                    {routine?.description ||
                      'No heavy lifting scheduled today. Focus on mobility, light walking, hydration and nutrition — recovery is where muscle adaptations occur.'}
                  </Text>
                </View>
              )}

              <View style={styles.statusRow}>
                <SnapStatusButton
                  label="Done"
                  icon={
                    <Check
                      size={14}
                      color={day?.status === 'COMPLETED' ? colors.primaryLight : colors.textSecondary}
                    />
                  }
                  active={day?.status === 'COMPLETED'}
                  activeColor={colors.primaryLight}
                  activeBackground={colors.primarySurface}
                  onPress={() => onUpdateStatus('COMPLETED')}
                  disabled={statusPending}
                />

                <SnapStatusButton
                  label="Rest"
                  icon={
                    <Moon
                      size={14}
                      color={day?.status === 'REST' ? colors.cyan : colors.textSecondary}
                    />
                  }
                  active={day?.status === 'REST'}
                  activeColor={colors.cyan}
                  activeBackground={colors.cyanGlow}
                  onPress={() => onUpdateStatus('REST')}
                  disabled={statusPending}
                />

                <SnapStatusButton
                  label="Skip"
                  icon={
                    <FastForward
                      size={14}
                      color={day?.status === 'MISSED' ? colors.warning : colors.textSecondary}
                    />
                  }
                  active={day?.status === 'MISSED'}
                  activeColor={colors.warning}
                  activeBackground={colors.amberGlow}
                  onPress={() => onUpdateStatus('MISSED')}
                  disabled={statusPending}
                />

                {day?.status && day.status !== 'UPCOMING' && (
                  <SnapStatusButton
                    icon={<RotateCcw size={13} color={colors.textMuted} />}
                    flex={0.5}
                    onPress={() => onUpdateStatus('UPCOMING')}
                    disabled={statusPending}
                    accessibilityLabel="Reset status"
                  />
                )}
              </View>

              {exercises.length > 0 ? (
                <Button
                  title="Start & log this workout"
                  icon={<Dumbbell size={18} color="#FFFFFF" />}
                  iconPosition="left"
                  onPress={onLogWorkout}
                  style={styles.dayAction}
                />
              ) : null}
            </>
          )}
        </>
      )}
    </Card>
  );
}
