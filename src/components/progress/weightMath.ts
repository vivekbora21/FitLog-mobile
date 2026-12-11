import { FadeInDown } from 'react-native-reanimated';
import { mondayKey, parseDateKey } from '../../lib/format';
import type { WeightEntry } from '../../types';

export const MUSCLE_FILTERS = ['All', 'Chest', 'Back', 'Legs', 'Shoulders', 'Arms'];
export const HISTORY_PAGE_SIZE = 5;
export const enter = (i: number) => FadeInDown.delay(50 + i * 50).duration(400);

export type TimeframeScope = '1W' | '1M' | '3M' | '6M' | '1Y' | 'ALL';
export const WEIGHT_PERIOD_OPTIONS: { value: TimeframeScope; label: string }[] = [
  { value: '1W', label: '1W' },
  { value: '1M', label: '1M' },
  { value: '3M', label: '3M' },
  { value: '6M', label: '6M' },
  { value: '1Y', label: '1Y' },
  { value: 'ALL', label: 'ALL' },
];

export type WeightTrendPoint = {
  date: string;
  rawWeight: number;
  trendWeight: number;
  variance: number;
};

export function computeWeightTrend(chronological: WeightEntry[]): WeightTrendPoint[] {
  if (chronological.length === 0) return [];
  const emaAlpha = 2 / (7 + 1);
  let prevEma = chronological[0].weight_kg;
  let prevDate = parseDateKey(chronological[0].date).getTime();

  return chronological.map((w, idx) => {
    const currDate = parseDateKey(w.date).getTime();
    const dayDiff = Math.max(1, Math.round((currDate - prevDate) / (1000 * 60 * 60 * 24)));
    const alpha = idx === 0 ? 1 : 1 - Math.pow(1 - emaAlpha, Math.min(dayDiff, 14));
    const trend =
      idx === 0 ? w.weight_kg : Math.round((alpha * w.weight_kg + (1 - alpha) * prevEma) * 100) / 100;
    prevEma = trend;
    prevDate = currDate;
    const variance = Math.round((w.weight_kg - trend) * 10) / 10;
    return { date: w.date, rawWeight: w.weight_kg, trendWeight: trend, variance };
  });
}

export type WeeklyWeight = { weekStart: string; avg: number; count: number; change: number | null };

export function computeWeeklyAverages(chronological: WeightEntry[]): WeeklyWeight[] {
  const byWeek = new Map<string, number[]>();
  for (const w of chronological) {
    const key = mondayKey(w.date);
    const list = byWeek.get(key) ?? [];
    list.push(w.weight_kg);
    byWeek.set(key, list);
  }
  let prev: number | null = null;
  return [...byWeek.keys()].sort().map((weekStart) => {
    const list = byWeek.get(weekStart)!;
    const avg = Math.round((list.reduce((s, v) => s + v, 0) / list.length) * 10) / 10;
    const change = prev == null ? null : Math.round((avg - prev) * 10) / 10;
    prev = avg;
    return { weekStart, avg, count: list.length, change };
  });
}
