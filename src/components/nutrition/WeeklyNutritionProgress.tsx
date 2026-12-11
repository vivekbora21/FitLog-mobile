import React, { useMemo, useState } from 'react';
import { View, Text } from 'react-native';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  Flame,
  Dumbbell,
  ShieldCheck,
  Check,
  Plus,
  Utensils,
  Calendar,
  GlassWater,
  RotateCcw,
  Sparkles,
  History,
} from 'lucide-react-native';
import { Card, Badge, PressableScale, ProgressBar } from '../ui';
import { NutritionHeroCard } from './NutritionHeroCard';
import { WeeklyCalorieBars } from './WeeklyCalorieBars';
import { spacing, motion, useTheme } from '../../theme';
import { useStyles } from './WeeklyNutritionProgress.styles';
import { formatNumber } from '../../types';
import type { MacroTarget, NutritionHistoryDay, WeeklyNutritionSummary } from '../../types';
import { calculateMacroRatio, computeWeeklyNutritionSummaries } from '../../lib/nutritionWeeks';
import { formatDayLabel } from '../../lib/format';
import { haptics } from '../../lib/haptics';

interface WeeklyNutritionProgressProps {
  history: NutritionHistoryDay[];
  targets?: MacroTarget | null;
  planMode?: string;
  targetType?: 'MAX' | 'MIN' | 'TARGET';
  selectedDate?: string;
  onSelectDate: (dateKey: string) => void;
  onLogMealForDate?: (dateKey: string) => void;
}

const enter = (i: number) => FadeInDown.delay(50 + i * 50).duration(380);

export function WeeklyNutritionProgress({
  history,
  targets,
  planMode = 'CUT',
  targetType = 'MAX',
  selectedDate,
  onSelectDate,
  onLogMealForDate,
}: WeeklyNutritionProgressProps) {
  const { colors } = useTheme();
  const styles = useStyles();

  // Compute all weekly summaries
  const weeks = useMemo(() => {
    return computeWeeklyNutritionSummaries(history, targets, planMode);
  }, [history, targets, planMode]);

  // Selected week index (0 = This Week, 1 = Last Week...)
  const [selectedWeekIndex, setSelectedWeekIndex] = useState(0);

  // Active week summary
  const [entriesLimit, setEntriesLimit] = useState<5 | 7>(5);
  // The 7-day bar chart gives the at-a-glance view; the full per-day list is detail
  // most people don't need open by default, so it starts collapsed.
  const [showDailyLogs, setShowDailyLogs] = useState(false);

  const activeWeek: WeeklyNutritionSummary | undefined = weeks[selectedWeekIndex] || weeks[0];

  const isCut = targetType === 'MAX' || planMode === 'CUT';
  const isBulk = targetType === 'MIN' || planMode === 'BULK';

  // Calculate macro ratios from weekly averages
  const macroRatios = useMemo(() => {
    if (!activeWeek) return { proteinPct: 30, carbsPct: 45, fatPct: 25 };
    return calculateMacroRatio(activeWeek.avg_protein, activeWeek.avg_carbs, activeWeek.avg_fat);
  }, [activeWeek]);

  const safeWeek = activeWeek ?? ({ days: [] } as unknown as WeeklyNutritionSummary);

  const {
    avg_calories,
    avg_protein,
    avg_carbs,
    avg_fat,
    avg_water_ml,
    target_calories,
    target_protein,
    target_carbs,
    target_fat,
    target_water,
    logged_count,
    net_calorie_diff,
    calorie_adherence_pct,
    protein_adherence_pct,
    copilot_insight,
    days,
  } = safeWeek;

  const visibleDays = useMemo(() => {
    if (entriesLimit === 7) return days;
    return days.slice(0, 5);
  }, [days, entriesLimit]);

  if (!activeWeek) return null;

  const calDiff = avg_calories - target_calories;
  const isProteinMet = target_protein > 0 && avg_protein >= target_protein;
  const weeklyCalorieBudget = target_calories * 7;
  const weeklyCaloriesConsumed = days.reduce((sum, d) => sum + d.total_calories, 0);

  // Calorie ring status (rendered inside dark HeroBanner, so always use hero* colors)
  let ringColor = colors.heroEmerald;
  let ringGradient = colors.heroCyan;
  let ringValueColor = colors.heroTextPrimary;
  let statusBadgeLabel = `${logged_count}/7 Days Logged`;
  let statusBadgeTone: 'emerald' | 'cyan' | 'amber' | 'slate' = 'slate';

  if (logged_count >= 5) {
    statusBadgeTone = 'emerald';
  } else if (logged_count >= 3) {
    statusBadgeTone = 'cyan';
  } else if (logged_count > 0) {
    statusBadgeTone = 'amber';
  }

  if (isCut) {
    if (avg_calories <= target_calories && logged_count > 0) {
      ringColor = colors.heroEmerald;
      ringGradient = colors.heroCyan;
    } else if (logged_count > 0) {
      ringColor = colors.heroAmber;
      ringGradient = colors.heroDanger;
      ringValueColor = colors.heroAmber;
    }
  } else if (isBulk) {
    if (avg_calories >= target_calories && logged_count > 0) {
      ringColor = colors.heroEmerald;
      ringGradient = colors.heroCyan;
    } else if (logged_count > 0) {
      ringColor = colors.heroAmber;
      ringGradient = colors.heroEmerald;
    }
  }


  const handlePrevWeek = () => {
    if (selectedWeekIndex < weeks.length - 1) {
      haptics.selection();
      setSelectedWeekIndex((i) => i + 1);
    }
  };

  const handleNextWeek = () => {
    if (selectedWeekIndex > 0) {
      haptics.selection();
      setSelectedWeekIndex((i) => i - 1);
    }
  };

  const handleResetToCurrent = () => {
    haptics.selection();
    setSelectedWeekIndex(0);
  };

  return (
    <View style={styles.container}>
      {/* 1. Week Navigation Bar */}
      <Animated.View entering={enter(0)}>
        <Card style={styles.weekNavCard}>
          <PressableScale
            onPress={handlePrevWeek}
            disabled={selectedWeekIndex >= weeks.length - 1}
            style={[styles.weekNavArrow, selectedWeekIndex >= weeks.length - 1 && styles.weekNavArrowDisabled]}
            accessibilityLabel="Previous week"
          >
            <ChevronLeft size={20} color={selectedWeekIndex >= weeks.length - 1 ? colors.textMuted : colors.textPrimary} />
          </PressableScale>

          <View style={styles.weekNavCenter}>
            <View style={styles.weekNavTitleRow}>
              <Calendar size={14} color={colors.primaryLight} />
              <Text style={styles.weekNavTitle}>{activeWeek.label}</Text>
            </View>
            <Text style={styles.weekNavSub}>
              {activeWeek.week_start} – {activeWeek.week_end}
            </Text>
          </View>

          <PressableScale
            onPress={handleNextWeek}
            disabled={selectedWeekIndex <= 0}
            style={[styles.weekNavArrow, selectedWeekIndex <= 0 && styles.weekNavArrowDisabled]}
            accessibilityLabel="Next week"
          >
            <ChevronRight size={20} color={selectedWeekIndex <= 0 ? colors.textMuted : colors.textPrimary} />
          </PressableScale>
        </Card>
      </Animated.View>

      {/* "Back to This Week" banner when browsing past weeks */}
      {selectedWeekIndex > 0 && (
        <Animated.View entering={enter(1)}>
          <PressableScale onPress={handleResetToCurrent} style={styles.resetWeekBtn}>
            <RotateCcw size={13} color={colors.primaryLight} />
            <Text style={styles.resetWeekBtnText}>Viewing past history · Jump to Current Week</Text>
          </PressableScale>
        </Animated.View>
      )}

      {/* 2. Hero: Weekly Average Daily Calories & Goal Adherence */}
      <Animated.View entering={enter(2)}>
        <NutritionHeroCard
          headerTitle="Weekly Average Nutrients"
          headerSubtitle={isCut ? 'Deficit Target Track' : isBulk ? 'Surplus Growth Floor' : 'Maintenance Pace'}
          headerIcon={
            <View
              style={[
                styles.planIconCircle,
                { backgroundColor: isBulk ? `${colors.heroAmber}26` : isCut ? `${colors.heroEmerald}26` : `${colors.heroCyan}26` },
              ]}
            >
              {isBulk ? (
                <Dumbbell size={16} color={colors.heroAmber} />
              ) : isCut ? (
                <Flame size={16} color={colors.heroEmerald} />
              ) : (
                <ShieldCheck size={16} color={colors.heroCyan} />
              )}
            </View>
          }
          headerBadgeLabel={statusBadgeLabel}
          headerBadgeTone={statusBadgeTone}
          percentage={calorie_adherence_pct}
          gaugeColor={ringColor}
          gaugeGradient={ringGradient}
          centerIcon={
            isBulk ? (
              <Dumbbell size={14} color={colors.heroAmber} />
            ) : isCut ? (
              <Flame size={14} color={colors.heroEmerald} />
            ) : (
              <ShieldCheck size={14} color={colors.heroCyan} />
            )
          }
          primaryValue={avg_calories > 0 ? formatNumber(avg_calories) : '--'}
          primaryValueColor={ringValueColor}
          primaryLabel="kcal / day avg"
          statusBadgeText={
            logged_count === 0
              ? 'No logs yet'
              : calDiff === 0
              ? 'On Target'
              : isCut
              ? calDiff < 0
                ? `${Math.abs(calDiff)} kcal Under`
                : `+${calDiff} kcal Over`
              : calDiff >= 0
              ? `+${calDiff} kcal Surplus`
              : `${Math.abs(calDiff)} kcal Needed`
          }
          statusBadgeTone={
            logged_count === 0
              ? 'slate'
              : calDiff === 0
              ? 'cyan'
              : isCut
              ? calDiff < 0
                ? 'emerald'
                : 'rose'
              : calDiff >= 0
              ? 'emerald'
              : 'amber'
          }
          stats={[
            {
              label: 'Daily Avg',
              value: avg_calories > 0 ? formatNumber(avg_calories) : '--',
              unit: avg_calories > 0 ? 'kcal' : undefined,
              icon: <Utensils size={11} color={colors.heroEmerald} />,
            },
            {
              label: isBulk ? 'Min Floor' : isCut ? 'Deficit Max' : 'Goal',
              value: formatNumber(target_calories),
              unit: 'kcal',
              icon: <ShieldCheck size={11} color={colors.heroCyan} />,
            },
            {
              label: 'Weekly Pace',
              value:
                logged_count === 0
                  ? '--'
                  : calDiff === 0
                  ? 'On Target'
                  : isCut
                  ? calDiff < 0
                    ? `${Math.abs(calDiff)} Under`
                    : `${calDiff} Over`
                  : calDiff >= 0
                  ? `+${calDiff} Surplus`
                  : `${Math.abs(calDiff)} Needed`,
              highlight: true,
              accentColor:
                logged_count === 0
                  ? colors.heroTextSecondary
                  : isCut
                  ? calDiff <= 0
                    ? colors.heroEmerald
                    : colors.heroDanger
                  : calDiff >= 0
                  ? colors.heroEmerald
                  : colors.heroAmber,
              badgeText:
                logged_count === 0
                  ? undefined
                  : calDiff === 0
                  ? 'Target'
                  : isCut
                  ? calDiff <= 0
                    ? 'Pacing Deficit'
                    : 'Over Budget'
                  : calDiff >= 0
                  ? 'Pacing Surplus'
                  : 'Under Target',
              badgeTone:
                logged_count === 0
                  ? 'slate'
                  : calDiff === 0
                  ? 'cyan'
                  : isCut
                  ? calDiff <= 0
                    ? 'emerald'
                    : 'rose'
                  : calDiff >= 0
                  ? 'emerald'
                  : 'amber',
              icon: (
                <TrendingUp
                  size={11}
                  color={
                    logged_count === 0
                      ? colors.heroTextSecondary
                      : isCut
                      ? calDiff <= 0
                        ? colors.heroEmerald
                        : colors.heroDanger
                      : colors.heroEmerald
                  }
                />
              ),
            },
          ]}
        >
          {/* Weekly Total Budget Bar */}
          {logged_count > 0 && (
            <View style={styles.netDiffPill}>
              <View style={styles.netDiffRow}>
                <Text style={styles.netDiffLabel}>
                  Weekly Total: <Text style={styles.netDiffBold}>{formatNumber(weeklyCaloriesConsumed)}</Text> / {formatNumber(weeklyCalorieBudget)} kcal
                </Text>
                <Text
                  style={[
                    styles.netDiffDelta,
                    { color: net_calorie_diff <= 0 ? colors.heroCyan : colors.heroAmber },
                  ]}
                >
                  {net_calorie_diff > 0 ? `+${formatNumber(net_calorie_diff)}` : formatNumber(net_calorie_diff)} kcal
                </Text>
              </View>
              <ProgressBar
                percentage={Math.min(100, Math.round((weeklyCaloriesConsumed / Math.max(1, weeklyCalorieBudget)) * 100))}
                color={isCut && weeklyCaloriesConsumed > weeklyCalorieBudget ? colors.heroAmber : colors.heroEmerald}
                height={6}
                style={{ marginTop: 6 }}
              />
            </View>
          )}

          {/* Copilot Insight note */}
          <View style={styles.insightBox}>
            <Sparkles size={15} color={colors.heroEmerald} style={{ marginTop: 1 }} />
            <Text style={styles.insightText}>{copilot_insight}</Text>
          </View>
        </NutritionHeroCard>
      </Animated.View>

      {/* 3. Daily Nutrient Averages + Caloric Ratio — one consolidated card instead of two */}
      <Animated.View entering={enter(3)}>
        <Card style={styles.nutrientBreakdownCard}>
        <Text style={styles.subSectionTitle}>Average Daily Macro Intake</Text>
        <View style={styles.macroGrid}>
          {/* Protein */}
          <View style={styles.macroCard}>
            <View style={styles.macroCardTop}>
              <View style={[styles.macroDot, { backgroundColor: colors.cyan }]} />
              <Text style={styles.macroCardTitle}>Protein</Text>
              {isProteinMet && <Check size={14} color={colors.success} />}
            </View>
            <Text style={styles.macroCardValue}>
              {avg_protein > 0 ? avg_protein : '--'}
              <Text style={styles.macroCardUnit}>g</Text>
            </Text>
            <Text style={styles.macroCardTarget}>Target: {formatNumber(target_protein)}g / day</Text>
            <ProgressBar
              percentage={protein_adherence_pct}
              color={colors.cyan}
              height={5}
              style={{ marginTop: spacing.sm }}
            />
            <Text style={styles.macroCardAdherence}>
              {protein_adherence_pct}% of goal
            </Text>
          </View>

          {/* Carbs */}
          <View style={styles.macroCard}>
            <View style={styles.macroCardTop}>
              <View style={[styles.macroDot, { backgroundColor: colors.amber }]} />
              <Text style={styles.macroCardTitle}>Carbs</Text>
            </View>
            <Text style={styles.macroCardValue}>
              {avg_carbs > 0 ? avg_carbs : '--'}
              <Text style={styles.macroCardUnit}>g</Text>
            </Text>
            <Text style={styles.macroCardTarget}>Target: {formatNumber(target_carbs)}g / day</Text>
            <ProgressBar
              percentage={target_carbs > 0 ? Math.round((avg_carbs / target_carbs) * 100) : 0}
              color={colors.amber}
              height={5}
              style={{ marginTop: spacing.sm }}
            />
            <Text style={styles.macroCardAdherence}>
              {target_carbs > 0 ? Math.round((avg_carbs / target_carbs) * 100) : 0}% of goal
            </Text>
          </View>

          {/* Fat */}
          <View style={styles.macroCard}>
            <View style={styles.macroCardTop}>
              <View style={[styles.macroDot, { backgroundColor: colors.violet }]} />
              <Text style={styles.macroCardTitle}>Fats</Text>
            </View>
            <Text style={styles.macroCardValue}>
              {avg_fat > 0 ? avg_fat : '--'}
              <Text style={styles.macroCardUnit}>g</Text>
            </Text>
            <Text style={styles.macroCardTarget}>Target: {formatNumber(target_fat)}g / day</Text>
            <ProgressBar
              percentage={target_fat > 0 ? Math.round((avg_fat / target_fat) * 100) : 0}
              color={colors.violet}
              height={5}
              style={{ marginTop: spacing.sm }}
            />
            <Text style={styles.macroCardAdherence}>
              {target_fat > 0 ? Math.round((avg_fat / target_fat) * 100) : 0}% of goal
            </Text>
          </View>

          {/* Water */}
          <View style={styles.macroCard}>
            <View style={styles.macroCardTop}>
              <GlassWater size={13} color={colors.blue} />
              <Text style={styles.macroCardTitle}>Hydration</Text>
            </View>
            <Text style={styles.macroCardValue}>
              {avg_water_ml > 0 ? (avg_water_ml / 1000).toFixed(1) : '--'}
              <Text style={styles.macroCardUnit}>L</Text>
            </Text>
            <Text style={styles.macroCardTarget}>Target: {(target_water / 1000).toFixed(1)}L / day</Text>
            <ProgressBar
              percentage={target_water > 0 ? Math.round((avg_water_ml / target_water) * 100) : 0}
              color={colors.blue}
              height={5}
              style={{ marginTop: spacing.sm }}
            />
            <Text style={styles.macroCardAdherence}>
              {target_water > 0 ? Math.round((avg_water_ml / target_water) * 100) : 0}% of goal
            </Text>
          </View>
        </View>

        <View style={styles.ratioDivider} />

        <View style={styles.ratioHeader}>
          <Text style={styles.ratioTitle}>Average Calorie Breakdown</Text>
          <Text style={styles.ratioSub}>Energy contribution</Text>
        </View>

        {/* Stacked Horizontal Bar */}
        <View style={styles.stackedBar}>
          <View style={[styles.stackedSegment, { flex: macroRatios.proteinPct, backgroundColor: colors.protein }]} />
          <View style={[styles.stackedSegment, { flex: macroRatios.carbsPct, backgroundColor: colors.carbs }]} />
          <View style={[styles.stackedSegment, { flex: macroRatios.fatPct, backgroundColor: colors.fat }]} />
        </View>

        {/* Legend */}
        <View style={styles.ratioLegend}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.protein }]} />
            <Text style={styles.legendText}>
              Protein: <Text style={styles.legendBold}>{macroRatios.proteinPct}%</Text>
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.carbs }]} />
            <Text style={styles.legendText}>
              Carbs: <Text style={styles.legendBold}>{macroRatios.carbsPct}%</Text>
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.fat }]} />
            <Text style={styles.legendText}>
              Fat: <Text style={styles.legendBold}>{macroRatios.fatPct}%</Text>
            </Text>
          </View>
        </View>
        </Card>
      </Animated.View>

      {/* 4. 7-Day Calorie Bar Chart — the at-a-glance weekly trend view */}
      <Animated.View entering={enter(4)}>
        <WeeklyCalorieBars
          days={days}
          targetCalories={target_calories}
          selectedDate={selectedDate}
          isCut={isCut}
          isBulk={isBulk}
          onSelectDate={onSelectDate}
        />
      </Animated.View>

      {/* 5. Day-by-Day Adherence List — collapsed by default; the bar chart above already
          gives the at-a-glance read, so the full per-day breakdown is progressive disclosure. */}
      <Animated.View entering={enter(5)} layout={LinearTransition.duration(motion.normal)}>
        <PressableScale
          haptic="selection"
          onPress={() => {
            haptics.selection();
            setShowDailyLogs((v) => !v);
          }}
          style={styles.dailyLogsToggleRow}
          accessibilityLabel={showDailyLogs ? 'Hide daily breakdown' : 'Show daily breakdown'}
          accessibilityHint="Toggles the detailed day-by-day nutrition list for this week"
        >
          <View style={styles.historyTitleRow}>
            <History size={16} color={colors.primaryLight} />
            <Text style={styles.subSectionTitle}>Daily Breakdown</Text>
          </View>
          <View style={styles.dailyLogsToggleRight}>
            <Badge
              label={`${logged_count}/7 logged`}
              tone={logged_count >= 5 ? 'emerald' : logged_count > 0 ? 'amber' : 'slate'}
            />
            {showDailyLogs ? (
              <ChevronUp size={18} color={colors.textMuted} />
            ) : (
              <ChevronDown size={18} color={colors.textMuted} />
            )}
          </View>
        </PressableScale>

        {showDailyLogs && (
        <Animated.View
          entering={FadeInDown.duration(motion.normal)}
          exiting={FadeOut.duration(motion.fast)}
          layout={LinearTransition.duration(motion.normal)}
        >
        <View style={styles.historySectionHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.historySubhead}>
              {entriesLimit === 5 ? 'Showing latest 5 entries' : 'Showing all 7 entries'} · {activeWeek.label}
            </Text>
          </View>

          {/* 5 vs 7 entries toggle */}
          <View style={styles.entriesToggleWrap}>
            <PressableScale
              haptic="selection"
              onPress={() => {
                haptics.selection();
                setEntriesLimit(5);
              }}
              style={[styles.entriesToggleBtn, entriesLimit === 5 && styles.entriesToggleBtnActive]}
              accessibilityLabel="Show latest 5 entries"
            >
              <Text style={[styles.entriesToggleText, entriesLimit === 5 && styles.entriesToggleTextActive]}>
                5 Entries
              </Text>
            </PressableScale>
            <PressableScale
              haptic="selection"
              onPress={() => {
                haptics.selection();
                setEntriesLimit(7);
              }}
              style={[styles.entriesToggleBtn, entriesLimit === 7 && styles.entriesToggleBtnActive]}
              accessibilityLabel="Show all 7 entries"
            >
              <Text style={[styles.entriesToggleText, entriesLimit === 7 && styles.entriesToggleTextActive]}>
                7 Entries
              </Text>
            </PressableScale>
          </View>
        </View>

        <Card style={styles.daysListCard}>
          {visibleDays.map((dayItem, idx) => {
            const isSelected = dayItem.date === selectedDate;
            const diff = dayItem.total_calories - target_calories;

            return (
              <View
                key={dayItem.date}
                style={[
                  styles.dayRow,
                  idx > 0 && styles.dayRowBorder,
                  isSelected && styles.dayRowSelected,
                ]}
              >
                <PressableScale
                  haptic="selection"
                  onPress={() => {
                    haptics.selection();
                    onSelectDate(dayItem.date);
                  }}
                  style={styles.dayRowLeft}
                  accessibilityLabel={`View log for ${dayItem.weekday}, ${dayItem.date}`}
                >
                  <View style={[styles.dayRowBadge, dayItem.is_today && styles.dayRowBadgeToday]}>
                    <Text style={[styles.dayRowWeekday, dayItem.is_today && { color: colors.primaryLight }]}>
                      {dayItem.weekday}
                    </Text>
                    <Text style={[styles.dayRowNumber, dayItem.is_today && { color: colors.primaryLight }]}>
                      {dayItem.day_number}
                    </Text>
                  </View>

                  <View style={styles.dayRowInfo}>
                    <View style={styles.dayRowTitleLine}>
                      <Text style={styles.dayRowTitle}>
                        {dayItem.is_today
                          ? `Today · ${dayItem.weekday}`
                          : formatDayLabel(dayItem.date)}
                      </Text>
                      {isSelected && <Badge label="Viewing" tone="cyan" />}
                    </View>

                    {dayItem.has_logged ? (
                      <View style={styles.dayRowMacros}>
                        <Text style={styles.dayRowMacroItem}>
                          P: <Text style={styles.dayRowMacroVal}>{Math.round(dayItem.total_protein)}g</Text>
                        </Text>
                        <Text style={styles.dayRowMacroDot}>·</Text>
                        <Text style={styles.dayRowMacroItem}>
                          C: <Text style={styles.dayRowMacroVal}>{Math.round(dayItem.total_carbs)}g</Text>
                        </Text>
                        <Text style={styles.dayRowMacroDot}>·</Text>
                        <Text style={styles.dayRowMacroItem}>
                          F: <Text style={styles.dayRowMacroVal}>{Math.round(dayItem.total_fat)}g</Text>
                        </Text>
                        {dayItem.water_consumed_ml > 0 && (
                          <>
                            <Text style={styles.dayRowMacroDot}>·</Text>
                            <Text style={styles.dayRowMacroItem}>
                              {(dayItem.water_consumed_ml / 1000).toFixed(1)}L
                            </Text>
                          </>
                        )}
                      </View>
                    ) : (
                      <Text style={styles.dayRowEmptyText}>
                        {dayItem.is_future ? 'Upcoming day' : 'No meals logged'}
                      </Text>
                    )}
                  </View>
                </PressableScale>

                {/* Right side: Calories & status */}
                <View style={styles.dayRowRight}>
                  {dayItem.has_logged ? (
                    <PressableScale
                      onPress={() => {
                        haptics.selection();
                        onSelectDate(dayItem.date);
                      }}
                      style={styles.dayRowCalBtn}
                    >
                      <Text style={styles.dayRowCalories}>
                        {formatNumber(dayItem.total_calories)}{' '}
                        <Text style={styles.dayRowCalTarget}>kcal</Text>
                      </Text>
                      <Text
                        style={[
                          styles.dayRowDelta,
                          {
                            color: isCut
                              ? diff <= 0
                                ? colors.success
                                : colors.warning
                              : diff >= 0
                              ? colors.success
                              : colors.amber,
                          },
                        ]}
                      >
                        {diff === 0 ? 'On target' : diff > 0 ? `+${diff}` : `${diff}`}
                      </Text>
                    </PressableScale>
                  ) : onLogMealForDate && !dayItem.is_future ? (
                    <PressableScale
                      onPress={() => onLogMealForDate(dayItem.date)}
                      style={styles.dayRowQuickLog}
                      accessibilityLabel={`Log food for ${dayItem.date}`}
                    >
                      <Plus size={13} color={colors.primaryLight} strokeWidth={2.5} />
                      <Text style={styles.dayRowQuickLogText}>Log</Text>
                    </PressableScale>
                  ) : null}
                </View>
              </View>
            );
          })}

          {/* Bottom toggle action button */}
          <View style={styles.daysListActionsRow}>
            <PressableScale
              haptic="selection"
              onPress={() => {
                haptics.selection();
                setEntriesLimit((c) => (c === 5 ? 7 : 5));
              }}
              style={styles.daysListActionBtn}
              accessibilityLabel={entriesLimit === 5 ? 'Show all 7 entries' : 'Show latest 5 entries'}
            >
              {entriesLimit === 5 ? (
                <ChevronDown size={14} color={colors.primaryLight} />
              ) : (
                <ChevronUp size={14} color={colors.primaryLight} />
              )}
              <Text style={styles.daysListActionText}>
                {entriesLimit === 5 ? 'Show all 7 entries' : 'Show latest 5 entries'}
              </Text>
            </PressableScale>
          </View>
        </Card>
        </Animated.View>
        )}
      </Animated.View>
    </View>
  );
}

