import React from 'react';
import { View, Text } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Check, ChevronRight, Dumbbell, FastForward, Moon, Plus, RotateCcw } from 'lucide-react-native';
import { Badge, Button, Card, PressableScale, SnapStatusButton } from '../../components/ui';
import { formatDayLabel, formatDuration, formatRelativeDay, formatVolume } from '../../lib/format';
import { spacing, useTheme } from '../../theme';
import type { CalendarDayInfo, WorkoutSession } from '../../types';
import { useWorkoutsStyles } from './workouts.styles';

function formatSelectedDateTitle(key: string, programDayNum?: number | null): string {
  const rel = formatRelativeDay(key);
  const parts = key.split('-');
  if (parts.length !== 3) return key;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  const formatted =
    rel === 'Today' || rel === 'Yesterday'
      ? `${rel}, ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
      : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  return programDayNum ? `Day ${programDayNum} · ${formatted}` : formatted;
}

function formatShortDay(key: string): string {
  const parts = key.split('-');
  if (parts.length !== 3) return key;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

interface SelectedDateCardProps {
  selectedDate: string;
  todayKey: string;
  selectedDateProgramDay?: number | null;
  selectedDateSessions: WorkoutSession[];
  selectedDayInfo?: CalendarDayInfo;
  statusPending: boolean;
  onSelectToday: () => void;
  onUpdateStatus: (status: 'COMPLETED' | 'REST' | 'SKIPPED' | 'CLEAR') => void;
  onViewSession: (id: string) => void;
  onLogForDate: (options?: { routineId?: string; dayNumber?: number }) => void;
}

export function SelectedDateCard({
  selectedDate,
  todayKey,
  selectedDateProgramDay,
  selectedDateSessions,
  selectedDayInfo,
  statusPending,
  onSelectToday,
  onUpdateStatus,
  onViewSession,
  onLogForDate,
}: SelectedDateCardProps) {
  const { colors } = useTheme();
  const styles = useWorkoutsStyles();

  return (
    <Animated.View entering={FadeInDown.delay(120).duration(420)}>
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitleInline}>
          {formatSelectedDateTitle(selectedDate, selectedDateProgramDay)}
        </Text>
        {selectedDate !== todayKey && (
          <PressableScale onPress={onSelectToday} style={styles.backTodayBtn}>
            <Text style={styles.backTodayText}>Today</Text>
          </PressableScale>
        )}
      </View>

      {selectedDateSessions.length > 0 ? (
        <Card elevated style={styles.todayCard}>
          <View style={styles.todayHeader}>
            <View style={styles.routineCol}>
              <Badge label="Completed Session" tone="emerald" />
              <Text style={styles.routineTitle}>
                {selectedDateSessions[0].title || 'Workout Session'}
              </Text>
              <Text style={styles.routineMeta}>
                {[
                  formatDuration(selectedDateSessions[0].duration_seconds),
                  selectedDateSessions[0].total_volume_kg
                    ? formatVolume(selectedDateSessions[0].total_volume_kg)
                    : null,
                  selectedDateSessions[0].total_calories
                    ? `${selectedDateSessions[0].total_calories} kcal`
                    : null,
                  selectedDateSessions[0].exercises?.length
                    ? `${selectedDateSessions[0].exercises.length} exercises`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            <View style={[styles.iconCircle, styles.iconCircleDone]}>
              <Check size={22} color={colors.textInverse} strokeWidth={3} />
            </View>
          </View>

          <Button
            title="View session details"
            variant="secondary"
            icon={<ChevronRight size={18} color={colors.textPrimary} />}
            onPress={() => onViewSession(selectedDateSessions[0].id)}
            style={styles.todayAction}
          />

          <Button
            title="Log another workout for this date"
            variant="ghost"
            icon={<Plus size={16} color={colors.primaryLight} />}
            onPress={() => onLogForDate()}
            style={{ marginTop: spacing.xs }}
          />
        </Card>
      ) : (
        <Card elevated style={styles.todayCard}>
          <View style={styles.todayHeader}>
            <View style={styles.routineCol}>
              <Badge
                label={
                  selectedDayInfo?.status === 'COMPLETED'
                    ? 'Completed'
                    : selectedDayInfo?.status === 'REST'
                      ? 'Rest Day'
                      : selectedDayInfo?.status === 'SKIPPED'
                        ? 'Skipped'
                        : 'No Workout Logged'
                }
                tone={
                  selectedDayInfo?.status === 'COMPLETED'
                    ? 'emerald'
                    : selectedDayInfo?.status === 'REST'
                      ? 'cyan'
                      : selectedDayInfo?.status === 'SKIPPED'
                        ? 'amber'
                        : 'slate'
                }
              />
              <Text style={styles.routineTitle}>
                {selectedDayInfo?.status === 'REST'
                  ? 'Rest & Recovery'
                  : selectedDayInfo?.status === 'SKIPPED'
                    ? 'Skipped Day'
                    : selectedDayInfo?.program_day?.routine_name || 'No Session Logged'}
              </Text>
              <Text style={styles.routineMeta}>
                {selectedDayInfo?.notes ||
                  (selectedDayInfo?.status === 'REST'
                    ? 'Rest scheduled. Recovery is where muscle grows.'
                    : 'Mark day status or tap below to record past workout.')}
              </Text>
            </View>
            <View
              style={[
                styles.iconCircle,
                selectedDayInfo?.status === 'REST' && { backgroundColor: colors.cyanGlow },
                selectedDayInfo?.status === 'COMPLETED' && styles.iconCircleDone,
              ]}
            >
              {selectedDayInfo?.status === 'REST' ? (
                <Moon size={22} color={colors.cyan} />
              ) : selectedDayInfo?.status === 'SKIPPED' ? (
                <FastForward size={22} color={colors.warning} />
              ) : selectedDayInfo?.status === 'COMPLETED' ? (
                <Check size={22} color={colors.textInverse} strokeWidth={3} />
              ) : (
                <Dumbbell size={22} color={colors.textMuted} />
              )}
            </View>
          </View>

          <View style={styles.statusRow}>
            <SnapStatusButton
              label="Done"
              icon={
                <Check
                  size={14}
                  color={selectedDayInfo?.status === 'COMPLETED' ? colors.primaryLight : colors.textSecondary}
                />
              }
              active={selectedDayInfo?.status === 'COMPLETED'}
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
                  color={selectedDayInfo?.status === 'REST' ? colors.cyan : colors.textSecondary}
                />
              }
              active={selectedDayInfo?.status === 'REST'}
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
                  color={selectedDayInfo?.status === 'SKIPPED' ? colors.warning : colors.textSecondary}
                />
              }
              active={selectedDayInfo?.status === 'SKIPPED'}
              activeColor={colors.warning}
              activeBackground={colors.amberGlow}
              onPress={() => onUpdateStatus('SKIPPED')}
              disabled={statusPending}
            />
            {selectedDayInfo?.status && (
              <SnapStatusButton
                icon={<RotateCcw size={13} color={colors.textMuted} />}
                flex={0.5}
                onPress={() => onUpdateStatus('CLEAR')}
                disabled={statusPending}
                accessibilityLabel="Reset status"
              />
            )}
          </View>

          <Button
            title={`Log workout for ${formatShortDay(selectedDate)}`}
            icon={<Plus size={18} color="#FFFFFF" />}
            iconPosition="left"
            onPress={() =>
              onLogForDate(
                selectedDayInfo?.program_day?.routine_id
                  ? {
                      routineId: selectedDayInfo.program_day.routine_id,
                      dayNumber: selectedDayInfo.program_day.day_number,
                    }
                  : undefined
              )
            }
            style={styles.todayAction}
          />
        </Card>
      )}
    </Animated.View>
  );
}

export function SessionRow({
  session,
  programDayNum,
  onPress,
}: {
  session: WorkoutSession;
  programDayNum?: number | null;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const styles = useWorkoutsStyles();
  const date = session.started_at ? new Date(session.started_at) : null;
  const duration = formatDuration(session.duration_seconds);
  const exerciseCount = session.exercises?.length || 0;
  const hasVolume = (session.total_volume_kg || 0) > 0;
  const primaryStat =
    hasVolume || !duration
      ? { value: formatVolume(session.total_volume_kg), label: 'Volume' }
      : { value: duration, label: 'Duration' };

  return (
    <Card style={styles.historyCard} onPress={onPress} accessibilityHint="Opens workout details">
      <View style={styles.historyRow}>
        <View style={styles.dateTile}>
          <Text style={styles.dateTileMonth}>
            {date ? date.toLocaleDateString('en-US', { month: 'short' }).toUpperCase() : '—'}
          </Text>
          <Text style={styles.dateTileDay}>{date ? date.getDate() : '--'}</Text>
          {programDayNum ? (
            <View style={styles.dateTileProgramBadge}>
              <Text style={styles.dateTileProgramText}>D{programDayNum}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.historyInfo}>
          <View style={styles.historyBadgeRow}>
            <Badge label="Completed" tone="emerald" />
            {programDayNum ? <Text style={styles.dayInlineTag}>Day {programDayNum}</Text> : null}
          </View>
          <Text style={styles.historyTitle} numberOfLines={1}>
            {session.title || 'Workout Session'}
          </Text>
          <Text style={styles.historyMeta} numberOfLines={1}>
            {[
              formatRelativeDay(session.started_at),
              hasVolume ? duration : null,
              exerciseCount ? `${exerciseCount} exercises` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        <View style={styles.historyVolumeBox}>
          <Text style={styles.historyVolumeValue}>{primaryStat.value}</Text>
          <Text style={styles.historyVolumeLabel}>{primaryStat.label}</Text>
        </View>
        <ChevronRight size={16} color={colors.textMuted} />
      </View>
    </Card>
  );
}

export function RestDayRow({
  date,
  dateKey,
  dayInfo,
  programDayNum,
  onPress,
}: {
  date: Date;
  dateKey: string;
  dayInfo?: CalendarDayInfo | null;
  programDayNum?: number | null;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const styles = useWorkoutsStyles();

  return (
    <Card style={styles.historyCard} onPress={onPress} accessibilityHint="Opens day options">
      <View style={styles.historyRow}>
        <View style={[styles.dateTile, styles.dateTileRest]}>
          <Text style={[styles.dateTileMonth, { color: colors.cyan }]}>
            {date.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}
          </Text>
          <Text style={styles.dateTileDay}>{date.getDate()}</Text>
          {programDayNum ? (
            <View style={[styles.dateTileProgramBadge, { backgroundColor: colors.cyanGlow }]}>
              <Text style={[styles.dateTileProgramText, { color: colors.cyan }]}>D{programDayNum}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.historyInfo}>
          <View style={styles.historyBadgeRow}>
            <Badge label="Rest Day" tone="cyan" />
            {programDayNum ? (
              <Text style={[styles.dayInlineTag, { color: colors.cyan }]}>Day {programDayNum}</Text>
            ) : null}
          </View>
          <Text style={styles.historyTitle} numberOfLines={1}>
            Rest &amp; Recovery
          </Text>
          <Text style={styles.historyMeta} numberOfLines={1}>
            {formatDayLabel(dateKey)} · {dayInfo?.notes || 'Active recovery & rest'}
          </Text>
        </View>
        <View style={[styles.statusIconBox, { backgroundColor: colors.cyanGlow }]}>
          <Moon size={18} color={colors.cyan} />
        </View>
        <ChevronRight size={16} color={colors.textMuted} />
      </View>
    </Card>
  );
}

export function SkippedDayRow({
  date,
  dateKey,
  dayInfo,
  programDayNum,
  onPress,
  onLogWorkout,
}: {
  date: Date;
  dateKey: string;
  dayInfo?: CalendarDayInfo | null;
  programDayNum?: number | null;
  onPress: () => void;
  onLogWorkout: () => void;
}) {
  const { colors } = useTheme();
  const styles = useWorkoutsStyles();

  return (
    <Card style={styles.historyCard}>
      <View style={styles.historyRow}>
        <PressableScale
          onPress={onPress}
          scaleTo={0.99}
          accessibilityHint="Opens day options"
          style={styles.historyMainPressable}
        >
          <View style={[styles.dateTile, styles.dateTileSkipped]}>
            <Text style={[styles.dateTileMonth, { color: colors.warning }]}>
              {date.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}
            </Text>
            <Text style={styles.dateTileDay}>{date.getDate()}</Text>
            {programDayNum ? (
              <View style={[styles.dateTileProgramBadge, { backgroundColor: colors.amberGlow }]}>
                <Text style={[styles.dateTileProgramText, { color: colors.warning }]}>
                  D{programDayNum}
                </Text>
              </View>
            ) : null}
          </View>
          <View style={styles.historyInfo}>
            <View style={styles.historyBadgeRow}>
              <Badge label="Skipped" tone="amber" />
              {programDayNum ? (
                <Text style={[styles.dayInlineTag, { color: colors.warning }]}>Day {programDayNum}</Text>
              ) : null}
            </View>
            <Text style={styles.historyTitle} numberOfLines={1}>
              {dayInfo?.program_day?.routine_name
                ? `${dayInfo.program_day.routine_name} (Skipped)`
                : 'Skipped Workout'}
            </Text>
            <Text style={styles.historyMeta} numberOfLines={1}>
              {formatDayLabel(dateKey)} · {dayInfo?.notes || 'Missed workout'}
            </Text>
          </View>
        </PressableScale>
        <PressableScale
          onPress={onLogWorkout}
          style={styles.logPillBtn}
          accessibilityLabel={`Log workout for ${formatShortDay(dateKey)}`}
        >
          <Plus size={13} color="#FFFFFF" strokeWidth={2.6} />
          <Text style={styles.logPillBtnText}>Log</Text>
        </PressableScale>
      </View>
    </Card>
  );
}

export function OpenDayRow({
  date,
  dateKey,
  programDayNum,
  onPress,
  onLogWorkout,
}: {
  date: Date;
  dateKey: string;
  programDayNum?: number | null;
  onPress: () => void;
  onLogWorkout: () => void;
}) {
  const { colors } = useTheme();
  const styles = useWorkoutsStyles();

  return (
    <Card style={styles.historyCard}>
      <View style={styles.historyRow}>
        <PressableScale
          onPress={onPress}
          scaleTo={0.99}
          accessibilityHint="Opens day options"
          style={styles.historyMainPressable}
        >
          <View style={styles.dateTile}>
            <Text style={styles.dateTileMonth}>
              {date.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}
            </Text>
            <Text style={styles.dateTileDay}>{date.getDate()}</Text>
            {programDayNum ? (
              <View style={styles.dateTileProgramBadge}>
                <Text style={styles.dateTileProgramText}>D{programDayNum}</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.historyInfo}>
            <Text style={styles.historyTitle} numberOfLines={1}>
              No Workout Logged
            </Text>
            <Text style={styles.historyMeta} numberOfLines={1}>
              Tap to record or mark rest
            </Text>
          </View>
        </PressableScale>
        <PressableScale
          onPress={onLogWorkout}
          style={styles.logPillBtnSecondary}
          accessibilityLabel={`Log workout for ${formatShortDay(dateKey)}`}
        >
          <Plus size={13} color={colors.primaryLight} strokeWidth={2.6} />
          <Text style={styles.logPillBtnSecondaryText}>Log</Text>
        </PressableScale>
      </View>
    </Card>
  );
}
