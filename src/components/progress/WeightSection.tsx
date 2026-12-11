import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  Scale,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react-native';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  HeroBanner,
  Input,
  PeriodFilter,
  PressableScale,
  ProgressBar,
  SwipeDeleteRow,
} from '../ui';
import {
  BarChart,
  LineChart,
  formatShortDate,
  type BarChartDatum,
  type LineChartMode,
} from '../charts';
import { radius, useTheme } from '../../theme';
import { formatDayLabel } from '../../lib/format';
import type { WeightEntry } from '../../types';
import { useStyles } from './progress.styles';
import {
  HISTORY_PAGE_SIZE,
  WEIGHT_PERIOD_OPTIONS,
  computeWeeklyAverages,
  computeWeightTrend,
  enter,
  type TimeframeScope,
} from './weightMath';

export function WeightSection({
  chronologicalWeights,
  recentWeights,
  currentWeight,
  startWeight,
  targetWeight,
  weightDelta,
  isLogging,
  setIsLogging,
  newWeight,
  setNewWeight,
  weightDate,
  setWeightDate,
  onSave,
  isSaving,
  onDelete,
  isLoading,
  isError,
  onRetry,
}: {
  chronologicalWeights: WeightEntry[];
  recentWeights: WeightEntry[];
  currentWeight: number | null;
  startWeight: number | null;
  targetWeight: number | null;
  weightDelta: number | null;
  isLogging: boolean;
  setIsLogging: (v: boolean) => void;
  newWeight: string;
  setNewWeight: (v: string) => void;
  weightDate: string;
  setWeightDate: (v: string) => void;
  onSave: () => void;
  isSaving: boolean;
  onDelete: (id: string, label: string) => void;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [timeframe, setTimeframe] = useState<TimeframeScope>('ALL');
  const [displayMode, setDisplayMode] = useState<LineChartMode>('both');
  const [cardFocus, setCardFocus] = useState<'ALL' | 'TRENDS' | 'LOG'>('ALL');
  const [goalCollapsed, setGoalCollapsed] = useState(false);
  const [trendChartCollapsed, setTrendChartCollapsed] = useState(false);
  const [weeklyChartCollapsed, setWeeklyChartCollapsed] = useState(false);
  const visibleWeights = showAllHistory
    ? recentWeights
    : recentWeights.slice(0, HISTORY_PAGE_SIZE);

  const latestTrendWeight = useMemo(() => {
    const trend = computeWeightTrend(chronologicalWeights);
    if (trend.length === 0) return null;
    return Math.round(trend[trend.length - 1].trendWeight * 10) / 10;
  }, [chronologicalWeights]);

  // Filter weights according to the selected period-filter scope
  const scopedWeights = useMemo(() => {
    if (chronologicalWeights.length === 0) return [];
    if (timeframe === 'ALL' || chronologicalWeights.length <= 1) return chronologicalWeights;
    const now = new Date();
    const daysMap: Record<TimeframeScope, number> = {
      '1W': 7,
      '1M': 30,
      '3M': 90,
      '6M': 180,
      '1Y': 365,
      ALL: 99999,
    };
    const cutoffTime = now.getTime() - daysMap[timeframe] * 24 * 60 * 60 * 1000;
    const filtered = chronologicalWeights.filter((w) => new Date(w.date).getTime() >= cutoffTime);
    return filtered.length > 0 ? filtered : chronologicalWeights;
  }, [chronologicalWeights, timeframe]);

  // Trend series shares computeWeightTrend() with the KPI card above so the
  // "7d Trend" figure never disagrees between the stat row and the chart.
  const trendPoints = useMemo(() => computeWeightTrend(scopedWeights), [scopedWeights]);

  const weeklyRate = useMemo(() => {
    if (trendPoints.length < 2) return null;
    const first = trendPoints[0];
    const latest = trendPoints[trendPoints.length - 1];
    const dStart = new Date(first.date).getTime();
    const dEnd = new Date(latest.date).getTime();
    const days = Math.max(1, (dEnd - dStart) / (1000 * 60 * 60 * 24));
    const rate = ((latest.trendWeight - first.trendWeight) / days) * 7;
    return Math.round(rate * 100) / 100;
  }, [trendPoints]);

  const chartData = useMemo(
    () => trendPoints.map((tp) => ({ value: tp.rawWeight, trendValue: tp.trendWeight, date: tp.date })),
    [trendPoints]
  );

  const baselineWeight = trendPoints[0]?.rawWeight ?? null;

  // Most users are cutting, but a target above the start weight means gains are progress.
  const lossIsGood = !(targetWeight != null && startWeight != null && targetWeight > startWeight);
  const goodColor = colors.primaryLight;
  const badColor = colors.amber;
  const isGood = (delta: number) => (lossIsGood ? delta < 0 : delta > 0);

  const goalProgress = useMemo(() => {
    if (targetWeight == null || startWeight == null || currentWeight == null) return null;
    const total = startWeight - targetWeight;
    if (total === 0) return null;
    const done = startWeight - currentWeight;
    const pct = Math.max(0, Math.min(100, Math.round((done / total) * 100)));
    const remaining = Math.round(Math.abs(currentWeight - targetWeight) * 10) / 10;
    return { pct, remaining };
  }, [targetWeight, startWeight, currentWeight]);

  const weekly = useMemo(() => computeWeeklyAverages(chronologicalWeights), [chronologicalWeights]);
  const weeklyBars: BarChartDatum[] = useMemo(
    () =>
      weekly
        .filter((w) => w.change != null)
        .slice(-12)
        .map((w) => ({
          key: w.weekStart,
          label: formatShortDate(w.weekStart),
          value: w.change!,
          color: w.change === 0 ? colors.textMuted : isGood(w.change!) ? goodColor : badColor,
          detail: `avg ${w.avg} kg`,
        })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [weekly, lossIsGood, colors]
  );
  const weeklyStats = useMemo(() => {
    if (weeklyBars.length === 0) return null;
    const avg = weeklyBars.reduce((s, b) => s + b.value, 0) / weeklyBars.length;
    const onTrack = weeklyBars.filter((b) => isGood(b.value)).length;
    const best = weeklyBars.reduce((a, b) => (isGood(b.value - a.value) ? b : a));
    return { avg: Math.round(avg * 100) / 100, onTrack, best };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weeklyBars, lossIsGood]);

  if (isError) {
    return (
      <View style={styles.sectionWrap}>
        <EmptyState
          icon={<Scale size={26} color={colors.amber} />}
          title="Couldn't load weight data"
          description="Check your connection and try again."
          action={<Button title="Retry" onPress={onRetry} />}
        />
      </View>
    );
  }

  if (isLoading) {
    return (
      <View style={styles.sectionWrap}>
        <View style={styles.heroStatCard}>
          <View style={styles.skeletonLineSm} />
          <View style={styles.skeletonLineLg} />
        </View>
        <View style={[styles.chartCard, styles.skeletonChart]} />
      </View>
    );
  }

  const showTrendsCards = cardFocus === 'ALL' || cardFocus === 'TRENDS';
  const showLogCards = cardFocus === 'ALL' || cardFocus === 'LOG';

  return (
    <View style={styles.sectionWrap}>
      {/* Obsidian-Emerald Weight Command Card */}
      <Animated.View entering={enter(0)}>
        <HeroBanner waveOpacity={0.45} contentStyle={styles.heroInner}>
            <View style={styles.heroTopBadges}>
              <View style={styles.heroBadgePill}>
                <Scale size={12} color="#6EE7B7" strokeWidth={2.3} />
                <Text style={styles.heroBadgePillText}>WEIGHT TRAJECTORY</Text>
              </View>
              {goalProgress && targetWeight != null ? (
                <View style={styles.heroGoalChip}>
                  <Text style={styles.heroGoalChipText}>
                    {goalProgress.pct}% to {targetWeight} kg
                  </Text>
                </View>
              ) : recentWeights[0]?.date ? (
                <Text style={styles.heroStatCaption} numberOfLines={1}>
                  as of {formatDayLabel(recentWeights[0].date)}
                </Text>
              ) : null}
            </View>

            <View style={styles.heroMainRow}>
              <View>
                <Text style={styles.heroStatLabel}>Current Scale Weight</Text>
                <Text style={styles.heroStatValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                  {currentWeight != null ? currentWeight : '--'}
                  <Text style={styles.heroStatUnit}> kg</Text>
                </Text>
              </View>
            </View>

            <View style={styles.heroQuickStatsRow}>
              <View style={styles.heroQuickStatTile}>
                <Text style={styles.heroQuickStatLabel}>7d Trend</Text>
                <Text style={styles.heroQuickStatVal} numberOfLines={1}>
                  {latestTrendWeight != null ? `${latestTrendWeight} kg` : '--'}
                </Text>
              </View>
              <View style={styles.heroQuickStatTile}>
                <Text style={styles.heroQuickStatLabel}>Weekly Pace</Text>
                <Text style={styles.heroQuickStatVal} numberOfLines={1}>
                  {weeklyRate != null ? `${weeklyRate > 0 ? '+' : ''}${weeklyRate} kg/wk` : 'Baseline'}
                </Text>
              </View>
              <View style={styles.heroQuickStatTile}>
                <Text style={styles.heroQuickStatLabel}>{targetWeight != null ? 'Target' : 'Starting'}</Text>
                <Text style={styles.heroQuickStatVal} numberOfLines={1}>
                  {targetWeight != null
                    ? `${targetWeight} kg`
                    : startWeight != null
                    ? `${startWeight} kg`
                    : '--'}
                </Text>
              </View>
            </View>
        </HeroBanner>
      </Animated.View>

      {/* Card Management Filter Bar */}
      <View style={styles.cardManagerBar}>
        {(
          [
            { key: 'ALL', label: 'All Cards' },
            { key: 'TRENDS', label: 'Trends Only' },
            { key: 'LOG', label: 'Logbook' },
          ] as const
        ).map((item) => {
          const active = cardFocus === item.key;
          return (
            <PressableScale
              key={item.key}
              haptic="selection"
              onPress={() => setCardFocus(item.key)}
              style={[styles.cardFocusPill, active && styles.cardFocusPillActive]}
              accessibilityLabel={`Show ${item.label}`}
            >
              <Text style={[styles.cardFocusText, active && styles.cardFocusTextActive]}>
                {item.label}
              </Text>
            </PressableScale>
          );
        })}
      </View>

      {showTrendsCards && (
      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, styles.kpiCardCyan]}>
          <Text style={styles.kpiLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            7d Trend
          </Text>
          <Text
            style={[styles.kpiValue, { color: colors.cyan }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            {latestTrendWeight != null ? `${latestTrendWeight}` : '--'}
            <Text style={styles.kpiUnit}> kg</Text>
          </Text>
        </View>

        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            Starting
          </Text>
          <Text
            style={styles.kpiValue}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            {startWeight != null ? `${startWeight}` : '--'}
            <Text style={styles.kpiUnit}> kg</Text>
          </Text>
        </View>

        <View
          style={[
            styles.kpiCard,
            weightDelta != null && weightDelta !== 0
              ? isGood(weightDelta)
                ? styles.kpiCardEmerald
                : styles.kpiCardAmber
              : null,
          ]}
        >
          <Text style={styles.kpiLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            Net Change
          </Text>
          <Text style={styles.kpiCaption} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            since start
          </Text>
          <View style={styles.deltaValueRow}>
            {weightDelta != null && weightDelta !== 0 ? (
              weightDelta > 0 ? (
                <TrendingUp size={12} color={isGood(weightDelta) ? goodColor : badColor} strokeWidth={2.4} />
              ) : (
                <TrendingDown size={12} color={isGood(weightDelta) ? goodColor : badColor} strokeWidth={2.4} />
              )
            ) : (
              <Minus size={12} color={colors.textMuted} strokeWidth={2.4} />
            )}
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[
                styles.kpiValue,
                styles.deltaText,
                weightDelta != null && weightDelta !== 0 && (isGood(weightDelta) ? styles.textSuccess : styles.textWarning),
              ]}
            >
              {weightDelta != null
                ? `${weightDelta > 0 ? '+' : ''}${weightDelta}`
                : '--'}
              <Text style={styles.kpiUnit}> kg</Text>
            </Text>
          </View>
        </View>

        {targetWeight != null ? (
          <View style={[styles.kpiCard, styles.kpiCardEmerald]}>
            <Text style={styles.kpiLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              Target
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[styles.kpiValue, { color: colors.primaryLight }]}
            >
              {targetWeight}
              <Text style={styles.kpiUnit}> kg</Text>
            </Text>
          </View>
        ) : (
          <PressableScale
            haptic="selection"
            onPress={() => router.push('/profile-edit')}
            style={[styles.kpiCard, styles.kpiCardMuted]}
            accessibilityLabel="Set a target weight"
          >
            <Text style={styles.kpiLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              Target
            </Text>
            <Text style={styles.kpiSetLink} numberOfLines={1}>
              Set target
            </Text>
          </PressableScale>
        )}
      </View>
      )}

      {showTrendsCards && goalProgress && targetWeight != null && (
        <Animated.View entering={enter(1)}>
          <Card style={styles.goalCard}>
            <View style={styles.goalHeader}>
              <Text style={styles.goalTitle}>Goal Progress</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={styles.goalPct}>{goalProgress.pct}%</Text>
                <PressableScale
                  haptic="selection"
                  onPress={() => setGoalCollapsed((v) => !v)}
                  style={styles.collapseBtn}
                  accessibilityLabel={goalCollapsed ? 'Expand goal progress card' : 'Collapse goal progress card'}
                >
                  {goalCollapsed ? (
                    <ChevronDown size={15} color={colors.textSecondary} />
                  ) : (
                    <ChevronUp size={15} color={colors.textSecondary} />
                  )}
                </PressableScale>
              </View>
            </View>
            {!goalCollapsed && (
              <>
                <ProgressBar percentage={goalProgress.pct} color={colors.primaryLight} height={10} />
                <View style={styles.goalFooter}>
                  <Text style={styles.goalMeta}>Start {startWeight} kg</Text>
                  <Text style={styles.goalMetaStrong}>
                    {goalProgress.remaining === 0 ? 'Goal reached' : `${goalProgress.remaining} kg to go`}
                  </Text>
                  <Text style={styles.goalMeta}>Target {targetWeight} kg</Text>
                </View>
              </>
            )}
          </Card>
        </Animated.View>
      )}

      {/* Trajectory Chart Card */}
      {showTrendsCards && (
      <Animated.View entering={enter(1)}>
        <Card elevated style={styles.chartCard}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.cardEyebrow}>Trend Trajectory</Text>
              <Text style={styles.cardTitle}>Weight Over Time</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Badge
                label={`${chronologicalWeights.length} weigh-in${
                  chronologicalWeights.length === 1 ? '' : 's'
                }`}
                tone="cyan"
              />
              <PressableScale
                haptic="selection"
                onPress={() => setTrendChartCollapsed((v) => !v)}
                style={styles.collapseBtn}
                accessibilityLabel={trendChartCollapsed ? 'Expand trend chart' : 'Collapse trend chart'}
              >
                {trendChartCollapsed ? (
                  <ChevronDown size={15} color={colors.textSecondary} />
                ) : (
                  <ChevronUp size={15} color={colors.textSecondary} />
                )}
              </PressableScale>
            </View>
          </View>

          {!trendChartCollapsed && (
          <>
          <View style={styles.periodFilterWrap}>
            <PeriodFilter
              options={WEIGHT_PERIOD_OPTIONS}
              value={timeframe}
              onChange={(v) => setTimeframe(v)}
              accessibilityLabel="Weight chart period"
            />
          </View>

          {trendPoints.length > 0 && (
            <View style={styles.chartControlBar}>
              <View style={styles.chartMetricRow}>
                <View style={styles.chartTrendPill}>
                  <Text style={styles.chartTrendPillLabel}>
                    {trendPoints.length === 1 ? 'Current' : '7d Trend'}
                  </Text>
                  <Text style={styles.chartTrendPillValue}>
                    {Math.round(trendPoints[trendPoints.length - 1].trendWeight * 10) / 10} kg
                  </Text>
                </View>
                {weeklyRate != null ? (
                  <View
                    style={[
                      styles.chartRatePill,
                      weeklyRate === 0
                        ? styles.pillNeutral
                        : isGood(weeklyRate)
                          ? styles.pillSuccess
                          : styles.pillWarning,
                    ]}
                  >
                    {weeklyRate < 0 ? (
                      <TrendingDown size={11} color={isGood(weeklyRate) ? goodColor : badColor} strokeWidth={2.5} />
                    ) : weeklyRate > 0 ? (
                      <TrendingUp size={11} color={isGood(weeklyRate) ? goodColor : badColor} strokeWidth={2.5} />
                    ) : (
                      <Minus size={11} color={colors.textMuted} strokeWidth={2.5} />
                    )}
                    <Text
                      style={[
                        styles.chartRatePillText,
                        weeklyRate === 0
                          ? { color: colors.textMuted }
                          : isGood(weeklyRate)
                            ? styles.textSuccess
                            : styles.textWarning,
                      ]}
                    >
                      {weeklyRate > 0 ? `+${weeklyRate}` : `${weeklyRate}`} kg/wk
                    </Text>
                  </View>
                ) : (
                  <View style={[styles.chartRatePill, styles.pillNeutral]}>
                    <Text style={[styles.chartRatePillText, { color: colors.textMuted }]}>Baseline</Text>
                  </View>
                )}
              </View>
            </View>
          )}

          <LineChart
            data={chartData}
            mode={displayMode}
            onModeChange={setDisplayMode}
            targetValue={targetWeight}
            targetLabel="Target"
            unit="kg"
            emptyState={{
              icon: <Scale size={24} color={colors.textMuted} />,
              title: 'No weigh-ins logged yet',
              subtitle: 'Tap "Record Weigh-in" to start your trend trajectory',
            }}
            renderTooltipExtra={(point) => {
              if (baselineWeight == null) return null;
              const deltaBaseline = Math.round((point.value - baselineWeight) * 10) / 10;
              if (deltaBaseline === 0) return null;
              return (
                <View style={styles.tooltipExtraRow}>
                  <Text style={styles.tooltipExtraLabel}>Since start</Text>
                  <Text
                    style={[
                      styles.tooltipExtraValue,
                      deltaBaseline < 0 ? styles.textSuccess : styles.textWarning,
                    ]}
                  >
                    {deltaBaseline > 0 ? `+${deltaBaseline}` : deltaBaseline} kg
                  </Text>
                </View>
              );
            }}
            accessibilityLabel="Weight trend chart"
          />
          </>
          )}
        </Card>
      </Animated.View>
      )}

      {showTrendsCards && weeklyBars.length >= 2 && weeklyStats && (
        <Animated.View entering={enter(2)}>
          <Card elevated style={styles.chartCard}>
            <View style={styles.cardHeader}>
              <View>
                <Text style={styles.cardEyebrow}>Week over Week</Text>
                <Text style={styles.cardTitle}>Weekly Change</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Badge label={`${weeklyBars.length} weeks`} tone="slate" />
                <PressableScale
                  haptic="selection"
                  onPress={() => setWeeklyChartCollapsed((v) => !v)}
                  style={styles.collapseBtn}
                  accessibilityLabel={weeklyChartCollapsed ? 'Expand weekly change chart' : 'Collapse weekly change chart'}
                >
                  {weeklyChartCollapsed ? (
                    <ChevronDown size={15} color={colors.textSecondary} />
                  ) : (
                    <ChevronUp size={15} color={colors.textSecondary} />
                  )}
                </PressableScale>
              </View>
            </View>

            {!weeklyChartCollapsed && (
            <>
            <View style={styles.statStrip}>
              <View style={styles.statStripItem}>
                <Text style={styles.statStripLabel}>Avg / week</Text>
                <Text
                  style={[
                    styles.statStripValue,
                    weeklyStats.avg !== 0 && (isGood(weeklyStats.avg) ? styles.textSuccess : styles.textWarning),
                  ]}
                >
                  {weeklyStats.avg > 0 ? '+' : ''}
                  {weeklyStats.avg} kg
                </Text>
              </View>
              <View style={styles.statStripDivider} />
              <View style={styles.statStripItem}>
                <Text style={styles.statStripLabel}>Best week</Text>
                <Text style={styles.statStripValue}>
                  {weeklyStats.best.value > 0 ? '+' : ''}
                  {weeklyStats.best.value} kg
                </Text>
              </View>
              <View style={styles.statStripDivider} />
              <View style={styles.statStripItem}>
                <Text style={styles.statStripLabel}>On track</Text>
                <Text style={styles.statStripValue}>
                  {weeklyStats.onTrack}/{weeklyBars.length}
                </Text>
              </View>
            </View>

            <BarChart
              data={weeklyBars}
              signed
              unit=" kg"
              height={150}
              formatValue={(v) => `${Math.round(v * 10) / 10}`}
              accessibilityLabel="Week over week change in average weight"
            />

            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: goodColor }]} />
                <Text style={styles.legendText}>{lossIsGood ? 'Down (toward goal)' : 'Up (toward goal)'}</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: badColor }]} />
                <Text style={styles.legendText}>{lossIsGood ? 'Up' : 'Down'}</Text>
              </View>
            </View>
            </>
            )}
          </Card>
        </Animated.View>
      )}

      {/* Log Form Collapse */}
      {isLogging && (
        <Animated.View entering={enter(1)}>
          <Card elevated highlighted style={styles.logFormCard}>
            <View style={styles.formHeader}>
              <Text style={styles.formTitle}>Record Weigh-in</Text>
              <PressableScale onPress={() => setIsLogging(false)}>
                <X size={18} color={colors.textMuted} />
              </PressableScale>
            </View>

            <View style={styles.formInputsRow}>
              <View style={styles.flex2}>
                <Input
                  label="Weight (kg)"
                  keyboardType="decimal-pad"
                  placeholder="e.g. 74.5"
                  value={newWeight}
                  onChangeText={setNewWeight}
                  autoFocus
                />
              </View>
              <View style={styles.flex3}>
                <Input
                  label="Date (YYYY-MM-DD)"
                  value={weightDate}
                  onChangeText={setWeightDate}
                />
              </View>
            </View>

            <Button
              title="Save Weigh-in"
              size="md"
              loading={isSaving}
              onPress={onSave}
              style={styles.saveBtn}
            />
          </Card>
        </Animated.View>
      )}

      {/* Weigh-in History List */}
      {showLogCards && (
      <Animated.View entering={enter(2)} style={styles.historyWrap}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Weigh-in History</Text>
          {!isLogging && (
            <PressableScale
              haptic="selection"
              onPress={() => setIsLogging(true)}
              style={styles.quickAddLink}
            >
              <Plus size={14} color={colors.primaryLight} />
              <Text style={styles.quickAddLinkText}>Log Weight</Text>
            </PressableScale>
          )}
        </View>

        {recentWeights.length === 0 ? (
          <EmptyState
            icon={<Scale size={26} color={colors.primaryLight} />}
            title="No weight entries yet"
            description="Log your morning weight periodically to track your body recomposition journey."
            action={
              <Button
                title="Log First Weigh-in"
                icon={<Plus size={16} color="#FFFFFF" />}
                iconPosition="left"
                onPress={() => setIsLogging(true)}
              />
            }
          />
        ) : (
          <View style={styles.historyList}>
            {visibleWeights.map((w) => {
              const idx = recentWeights.indexOf(w);
              const prev = recentWeights[idx + 1];
              const diff =
                prev != null ? Number((w.weight_kg - prev.weight_kg).toFixed(2)) : null;

              return (
                <SwipeDeleteRow
                  key={w.id}
                  borderRadius={radius.md}
                  onDelete={() => onDelete(w.id, `${w.weight_kg} kg on ${w.date}`)}
                >
                  <View style={styles.historyItem}>
                    <View style={styles.historyLeft}>
                      <View style={styles.historyDateBox}>
                        <Calendar size={14} color={colors.primaryLight} />
                        <Text style={styles.historyDate}>{formatDayLabel(w.date)}</Text>
                      </View>
                      <Text style={styles.historyIsoDate}>{w.date}</Text>
                    </View>

                    <View style={styles.historyRight}>
                      <View style={styles.historyWeightCol}>
                        <Text style={styles.historyWeightVal}>
                          {w.weight_kg} <Text style={styles.historyWeightUnit}>kg</Text>
                        </Text>
                        {diff != null && (
                          <Text
                            style={[
                              styles.historyDiff,
                              diff < 0 ? styles.textSuccess : diff > 0 ? styles.textWarning : null,
                            ]}
                          >
                            {diff > 0 ? `+${diff}` : `${diff}`} kg
                          </Text>
                        )}
                      </View>

                      <PressableScale
                        haptic="medium"
                        onPress={() => onDelete(w.id, `${w.weight_kg} kg on ${w.date}`)}
                        style={styles.historyDeleteBtn}
                        accessibilityLabel="Delete entry"
                      >
                        <Trash2 size={16} color={colors.textMuted} />
                      </PressableScale>
                    </View>
                  </View>
                </SwipeDeleteRow>
              );
            })}
          </View>
        )}

        {recentWeights.length > HISTORY_PAGE_SIZE && (
          <PressableScale
            haptic="selection"
            onPress={() => setShowAllHistory((v) => !v)}
            style={styles.showMoreBtn}
            accessibilityLabel={showAllHistory ? 'Show fewer weigh-ins' : 'Show all weigh-ins'}
          >
            <Text style={styles.showMoreText}>
              {showAllHistory ? 'Show less' : `Show all ${recentWeights.length} weigh-ins`}
            </Text>
            {showAllHistory ? (
              <ChevronUp size={16} color={colors.primaryLight} />
            ) : (
              <ChevronDown size={16} color={colors.primaryLight} />
            )}
          </PressableScale>
        )}
      </Animated.View>
      )}
    </View>
  );
}
