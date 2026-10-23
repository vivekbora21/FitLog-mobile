import React, { useMemo, useState } from 'react';
import { View, Text } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Flame } from 'lucide-react-native';
import { Card, Badge, PeriodFilter, ProgressBar } from '../ui';
import { BarChart, type BarChartDatum } from '../charts';
import { useTheme } from '../../theme';
import { useStyles } from './CalorieBurnSection.styles';
import { formatNumber } from '../../types';
import type { DashboardStats, CalorieBurnHistoryDay } from '../../types';
import { toDateKey } from '../../lib/format';

interface CalorieBurnSectionProps {
  dashboardStats?: DashboardStats | null;
  history?: CalorieBurnHistoryDay[];
  isLoading?: boolean;
}

type Granularity = 'DAY' | 'WEEK' | 'MONTH';

const GRANULARITIES: { value: Granularity; label: string }[] = [
  { value: 'DAY', label: 'Days' },
  { value: 'WEEK', label: 'Weeks' },
  { value: 'MONTH', label: 'Months' },
];

function parseDateKey(key: string): Date {
  return new Date(`${key}T00:00:00`);
}

function buildDayBuckets(history: CalorieBurnHistoryDay[], count: number): BarChartDatum[] {
  return [...history]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-count)
    .map((d) => ({
      key: d.date,
      label: parseDateKey(d.date).toLocaleDateString('en-US', { weekday: 'short' }),
      value: d.calories_burned,
      active: d.has_workout,
    }));
}

function mondayOf(d: Date): Date {
  const dow = d.getDay();
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMonday);
  return monday;
}

function buildWeekBuckets(history: CalorieBurnHistoryDay[], count: number): BarChartDatum[] {
  const byWeek = new Map<string, { sum: number; active: boolean }>();
  for (const d of history) {
    const key = toDateKey(mondayOf(parseDateKey(d.date)));
    const entry = byWeek.get(key) || { sum: 0, active: false };
    entry.sum += d.calories_burned;
    if (d.has_workout) entry.active = true;
    byWeek.set(key, entry);
  }
  return [...byWeek.keys()]
    .sort()
    .slice(-count)
    .map((key) => {
      const entry = byWeek.get(key)!;
      return {
        key,
        label: parseDateKey(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        value: entry.sum,
        active: entry.active,
      };
    });
}

function buildMonthBuckets(history: CalorieBurnHistoryDay[], count: number): BarChartDatum[] {
  const byMonth = new Map<string, { sum: number; active: boolean }>();
  for (const d of history) {
    const key = d.date.slice(0, 7);
    const entry = byMonth.get(key) || { sum: 0, active: false };
    entry.sum += d.calories_burned;
    if (d.has_workout) entry.active = true;
    byMonth.set(key, entry);
  }
  return [...byMonth.keys()]
    .sort()
    .slice(-count)
    .map((key) => {
      const entry = byMonth.get(key)!;
      const [y, m] = key.split('-').map(Number);
      return {
        key,
        label: new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short' }),
        value: entry.sum,
        active: entry.active,
      };
    });
}

const enter = (i: number) => FadeInDown.delay(50 + i * 50).duration(380);

export function CalorieBurnSection({ dashboardStats, history, isLoading }: CalorieBurnSectionProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [granularity, setGranularity] = useState<Granularity>('DAY');

  const adherence = dashboardStats?.adherence?.calories_burned;
  const weekBurned = adherence?.actual ?? 0;
  const weekTarget = adherence?.target ?? 2000;
  const pct = weekTarget > 0 ? Math.round((weekBurned / weekTarget) * 100) : 0;
  const diff = weekBurned - weekTarget;

  const hasAnyWorkout = (history || []).some((d) => d.has_workout);

  const buckets = useMemo<BarChartDatum[]>(() => {
    if (!history || !history.length) return [];
    if (granularity === 'DAY') return buildDayBuckets(history, 14);
    if (granularity === 'WEEK') return buildWeekBuckets(history, 8);
    return buildMonthBuckets(history, 6);
  }, [history, granularity]);

  const totalBurned = buckets.reduce((sum, b) => sum + b.value, 0);
  const activeCount = buckets.filter((b) => b.active).length;
  const granularityNoun = granularity === 'DAY' ? 'days' : granularity === 'WEEK' ? 'weeks' : 'months';

  if (isLoading && !history) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading workout calorie data...</Text>
      </View>
    );
  }

  if (!hasAnyWorkout) {
    return (
      <Card style={styles.emptyCard}>
        <Flame size={32} color={colors.rose} />
        <Text style={styles.emptyTitle}>No workouts logged yet</Text>
        <Text style={styles.emptySub}>
          Log a workout or cardio session in the Workout tab to start tracking calories burned.
        </Text>
      </Card>
    );
  }

  return (
    <View style={styles.container}>
      <Animated.View entering={enter(0)} style={styles.metricsRow}>
        <Card style={[styles.metricCard, { flex: 1 }]}>
          <Flame size={14} color={colors.rose} />
          <Text style={styles.metricLabel}>This Week</Text>
          <Text style={[styles.metricValue, { color: colors.rose }]}>
            {formatNumber(weekBurned)}
            <Text style={styles.metricUnit}> kcal</Text>
          </Text>
          <Text style={styles.metricTarget}>Goal: {formatNumber(weekTarget)} kcal</Text>
          <ProgressBar percentage={Math.min(100, pct)} color={colors.rose} height={8} style={{ marginVertical: 6 }} />
          <View style={styles.metricAdherenceRow}>
            <View
              style={[
                styles.metricStatusDot,
                { backgroundColor: diff >= 0 ? colors.success : colors.amber },
              ]}
            />
            <Text style={styles.metricAdherenceText}>
              {diff >= 0
                ? `${formatNumber(diff)} kcal over goal`
                : `${formatNumber(-diff)} kcal to go`}
            </Text>
          </View>
        </Card>
      </Animated.View>

      <Animated.View entering={enter(1)}>
        <Card elevated style={styles.chartCard}>
          <View style={styles.chartHeader}>
            <View style={styles.chartHeaderLeft}>
              <View style={styles.chartIconBadge}>
                <Flame size={13} color={colors.rose} />
              </View>
              <View>
                <Text style={styles.chartTitle}>History</Text>
                <Text style={styles.chartSub}>
                  {formatNumber(totalBurned)} kcal · {activeCount} active {granularityNoun}
                </Text>
              </View>
            </View>
            <Badge label={`${pct}% of weekly goal`} tone={pct >= 100 ? 'emerald' : pct >= 50 ? 'amber' : 'slate'} />
          </View>

          <View style={styles.periodFilterWrap}>
            <PeriodFilter
              options={GRANULARITIES}
              value={granularity}
              onChange={setGranularity}
              accessibilityLabel="Calorie burn granularity"
            />
          </View>

          {buckets.length ? (
            <BarChart
              data={buckets}
              color={colors.rose}
              unit=""
              targetValue={granularity === 'DAY' ? Math.round(weekTarget / 7) : granularity === 'WEEK' ? weekTarget : null}
              targetLabel={granularity === 'DAY' ? 'Daily goal' : 'Weekly goal'}
              formatValue={(v) => formatNumber(Math.round(v))}
              accessibilityLabel="Calories burned history"
            />
          ) : (
            <View style={styles.emptyChartBox}>
              <Flame size={24} color={colors.textMuted} />
              <Text style={styles.emptyChartText}>No calorie data logged yet for this period.</Text>
            </View>
          )}
        </Card>
      </Animated.View>
    </View>
  );
}
