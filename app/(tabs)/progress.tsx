import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  Alert,
  TextInput,
  ImageBackground,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import {
  Scale,
  Trophy,
  Ruler,
  TrendingUp,
  TrendingDown,
  Minus,
  Plus,
  Trash2,
  Search,
  Calendar,
  X,
  ChevronDown,
  ChevronUp,
  Utensils,
  Camera,
  Sparkles,
  Flame,
  Award,
} from 'lucide-react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api, extractErrorMessage } from '../../src/api/client';
import { NutritionProgressSection } from '../../src/components/progress/NutritionProgressSection';
import { CalorieBurnSection } from '../../src/components/progress/CalorieBurnSection';
import { ProgressPhotoGallery } from '../../src/components/progress/ProgressPhotoGallery';
import { AchievementsSection } from '../../src/components/progress/AchievementsSection';
import {
  PrCelebrationModal,
  type PrCelebrationData,
} from '../../src/components/progress/PrCelebrationModal';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PeriodFilter,
  PressableScale,
  ProgressBar,
  ScreenHeader,
} from '../../src/components/ui';
import {
  LineChart,
  BarChart,
  HBarChart,
  formatShortDate,
  type LineChartMode,
  type BarChartDatum,
  type HBarDatum,
} from '../../src/components/charts';
import { useTabBarClearance } from '../../src/components/navigation/TabBar';
import { useTheme } from '../../src/theme';
import { useStyles } from '../../src/components/progress/progress.styles';
import { formatDayLabel, parseNumberInput, toDateKey } from '../../src/lib/format';
import { haptics } from '../../src/lib/haptics';
import { useAuth } from '../../src/providers/auth';
import type { BodyMeasurement, PersonalRecord, WeightEntry } from '../../src/types';

type TabKey = 'WEIGHT' | 'PHOTOS' | 'NUTRITION' | 'BURN' | 'MEASUREMENTS' | 'PRS' | 'ACHIEVEMENTS';

const TABS: { key: TabKey; label: string; icon: typeof Scale }[] = [
  { key: 'WEIGHT', label: 'Weight', icon: Scale },
  { key: 'PHOTOS', label: 'Photos', icon: Camera },
  { key: 'NUTRITION', label: 'Nutrition', icon: Utensils },
  { key: 'BURN', label: 'Activity', icon: Flame },
  { key: 'MEASUREMENTS', label: 'Measurements', icon: Ruler },
  { key: 'PRS', label: 'Records', icon: Trophy },
  { key: 'ACHIEVEMENTS', label: 'Achievements', icon: Award },
];

const MUSCLE_FILTERS = ['All', 'Chest', 'Back', 'Legs', 'Shoulders', 'Arms'];

const enter = (i: number) => FadeInDown.delay(50 + i * 50).duration(400);
const HISTORY_PAGE_SIZE = 5;

type WeightTrendPoint = {
  date: string;
  rawWeight: number;
  trendWeight: number;
  variance: number;
};

// Single source of truth for "trend weight": a 7-day exponential moving average
// that smooths day-to-day noise (hydration, food, bowel movements) out of raw
// scale readings so the underlying trajectory is visible. alpha = 2/(7+1); the
// gap between log dates scales the per-step alpha (capped at 14 days) so an
// irregular logging cadence doesn't under- or over-weight a reading.
// Used identically by the KPI card and the trend chart so they never disagree.
function computeWeightTrend(chronological: WeightEntry[]): WeightTrendPoint[] {
  if (chronological.length === 0) return [];
  const emaAlpha = 2 / (7 + 1);
  let prevEma = chronological[0].weight_kg;
  let prevDate = new Date(chronological[0].date).getTime();

  return chronological.map((w, idx) => {
    const currDate = new Date(w.date).getTime();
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

function mondayKey(dateKey: string): string {
  const d = new Date(`${dateKey.slice(0, 10)}T00:00:00`);
  const dow = d.getDay();
  d.setDate(d.getDate() + (dow === 0 ? -6 : 1 - dow));
  return toDateKey(d);
}

type WeeklyWeight = { weekStart: string; avg: number; count: number; change: number | null };

function computeWeeklyAverages(chronological: WeightEntry[]): WeeklyWeight[] {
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

export default function ProgressScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const bottomClearance = useTabBarClearance();
  const queryClient = useQueryClient();
  const router = useRouter();
  const { user } = useAuth();
  const { quickAdd } = useLocalSearchParams<{ quickAdd?: string }>();
  const [activeTab, setActiveTab] = useState<TabKey>(() => (quickAdd === 'photo' ? 'PHOTOS' : 'WEIGHT'));

  // Queries
  const {
    data: weights = [],
    isLoading: isWeightsLoading,
    isRefetching: isWeightsRefetching,
    isError: isWeightsError,
    refetch: refetchWeights,
  } = useQuery({
    queryKey: ['weights'],
    queryFn: () => api.getWeights(),
  });

  const {
    data: nutritionHistory,
    isLoading: isNutritionLoading,
    isRefetching: isNutritionRefetching,
    refetch: refetchNutrition,
  } = useQuery({
    queryKey: ['nutritionHistory', 365],
    queryFn: () => api.getNutritionHistory(365),
  });

  const {
    data: prs = [],
    isLoading: isPrsLoading,
    isRefetching: isPrsRefetching,
    refetch: refetchPrs,
  } = useQuery({
    queryKey: ['personalRecords'],
    queryFn: () => api.getPersonalRecords(),
  });

  const {
    data: measurements = [],
    isLoading: isMeasurementsLoading,
    isRefetching: isMeasurementsRefetching,
    refetch: refetchMeasurements,
  } = useQuery({
    queryKey: ['bodyMeasurements'],
    queryFn: () => api.getBodyMeasurements(),
  });

  const {
    data: photoGroups = [],
    isLoading: isPhotosLoading,
    isRefetching: isPhotosRefetching,
    refetch: refetchPhotos,
  } = useQuery({
    queryKey: ['progressPhotosByDate'],
    queryFn: () => api.getProgressPhotosByDate(),
  });

  const { data: dashboardStats } = useQuery({
    queryKey: ['dashboardStats'],
    queryFn: () => api.getDashboardStats(),
  });

  const {
    data: calorieBurnHistory,
    isLoading: isCalorieBurnLoading,
    isRefetching: isCalorieBurnRefetching,
    refetch: refetchCalorieBurn,
  } = useQuery({
    queryKey: ['calorieBurnHistory', 180],
    queryFn: () => api.getCalorieBurnHistory(180),
    enabled: activeTab === 'BURN',
  });

  const isRefreshing =
    isWeightsRefetching ||
    isPhotosRefetching ||
    isNutritionRefetching ||
    isPrsRefetching ||
    isMeasurementsRefetching ||
    isCalorieBurnRefetching;
  const onRefresh = async () => {
    haptics.light();
    await Promise.all([
      refetchWeights(),
      refetchPhotos(),
      refetchNutrition(),
      refetchPrs(),
      refetchMeasurements(),
      ...(activeTab === 'BURN' ? [refetchCalorieBurn()] : []),
    ]);
  };

  // Weight Logging State
  // Jump straight into logging when arriving from the Quick Add sheet.
  const [isLoggingWeight, setIsLoggingWeight] = useState(() => quickAdd === 'weight');
  const [newWeight, setNewWeight] = useState('');
  const [weightDate, setWeightDate] = useState(() => toDateKey(new Date()));

  const logWeightMutation = useMutation({
    mutationFn: async () => {
      const val = parseNumberInput(newWeight);
      if (!val || val <= 0 || val > 400) {
        throw new Error('Please enter a valid weight between 30 and 400 kg.');
      }
      await api.logWeight(weightDate, val);
    },
    onSuccess: () => {
      haptics.success();
      setNewWeight('');
      setIsLoggingWeight(false);
      queryClient.invalidateQueries({ queryKey: ['weights'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
    },
    onError: (err) => {
      haptics.error();
      Alert.alert("Couldn't save weight", extractErrorMessage(err));
    },
  });

  const deleteWeightMutation = useMutation({
    mutationFn: (id: string) => api.deleteWeight(id),
    onSuccess: () => {
      haptics.success();
      queryClient.invalidateQueries({ queryKey: ['weights'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
    },
    onError: (err) => {
      haptics.error();
      Alert.alert("Couldn't delete weight entry", extractErrorMessage(err));
    },
  });

  const confirmDeleteWeight = (id: string, label: string) => {
    haptics.warning();
    Alert.alert('Delete weigh-in?', `Remove the entry for ${label}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => deleteWeightMutation.mutate(id),
      },
    ]);
  };

  // PR Filters & Celebration State
  const [prSearch, setPrSearch] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState('All');
  const [celebratingPr, setCelebratingPr] = useState<PrCelebrationData | null>(null);
  const [isLoggingPr, setIsLoggingPr] = useState(false);
  const [prExerciseQuery, setPrExerciseQuery] = useState('');
  const [selectedExercise, setSelectedExercise] = useState<{ id: string; name: string } | null>(null);
  const [prWeight, setPrWeight] = useState('');
  const [prReps, setPrReps] = useState('1');
  const [prDate, setPrDate] = useState(() => toDateKey(new Date()));

  const { data: searchedExercises = [] } = useQuery({
    queryKey: ['exercisesPrSearch', prExerciseQuery],
    queryFn: () => api.searchExercises(prExerciseQuery),
    enabled: isLoggingPr,
  });

  const logPrMutation = useMutation({
    mutationFn: async () => {
      const w = parseNumberInput(prWeight);
      const r = parseInt(prReps, 10) || 1;
      if (!selectedExercise?.id) {
        throw new Error('Please select an exercise from the list.');
      }
      if (!w || w <= 0 || w > 700) {
        throw new Error('Please enter a valid weight.');
      }
      return api.logPersonalRecord({
        exercise: selectedExercise.id,
        max_weight_kg: w,
        reps: r,
        achieved_at: prDate,
      });
    },
    onSuccess: (savedRecord) => {
      haptics.success();
      setIsLoggingPr(false);
      setPrWeight('');
      setPrReps('1');
      setPrExerciseQuery('');
      const exName = selectedExercise?.name || savedRecord.exercise_name || 'Exercise';
      setSelectedExercise(null);
      queryClient.invalidateQueries({ queryKey: ['personalRecords'] });
      setCelebratingPr({
        exercise_name: exName,
        max_weight_kg: savedRecord.max_weight_kg,
        reps: savedRecord.reps,
        estimated_one_rep_max: savedRecord.estimated_one_rep_max,
        achieved_at: savedRecord.achieved_at,
      });
    },
    onError: (err) => {
      haptics.error();
      Alert.alert("Couldn't save PR", extractErrorMessage(err));
    },
  });

  const filteredPrs = useMemo(() => {
    return prs.filter((item) => {
      const matchSearch =
        !prSearch.trim() ||
        item.exercise_name?.toLowerCase().includes(prSearch.toLowerCase()) ||
        item.primary_muscle?.toLowerCase().includes(prSearch.toLowerCase());
      const matchMuscle =
        selectedMuscle === 'All' ||
        item.primary_muscle?.toLowerCase().includes(selectedMuscle.toLowerCase());
      return matchSearch && matchMuscle;
    });
  }, [prs, prSearch, selectedMuscle]);

  // Measurements Logging State
  const [isLoggingMeasurement, setIsLoggingMeasurement] = useState(false);
  const [mDate, setMDate] = useState(() => toDateKey(new Date()));
  const [mWaist, setMWaist] = useState('');
  const [mChest, setMChest] = useState('');
  const [mArms, setMArms] = useState('');
  const [mHips, setMHips] = useState('');
  const [mThighs, setMThighs] = useState('');
  const [mNotes, setMNotes] = useState('');

  const logMeasurementMutation = useMutation({
    mutationFn: async () => {
      await api.logBodyMeasurement({
        date: mDate,
        waist_cm: parseNumberInput(mWaist),
        chest_cm: parseNumberInput(mChest),
        arms_cm: parseNumberInput(mArms),
        hips_cm: parseNumberInput(mHips),
        thighs_cm: parseNumberInput(mThighs),
        notes: mNotes.trim(),
      });
    },
    onSuccess: () => {
      haptics.success();
      setIsLoggingMeasurement(false);
      setMWaist('');
      setMChest('');
      setMArms('');
      setMHips('');
      setMThighs('');
      setMNotes('');
      queryClient.invalidateQueries({ queryKey: ['bodyMeasurements'] });
    },
    onError: (err) => {
      haptics.error();
      Alert.alert("Couldn't save measurements", extractErrorMessage(err));
    },
  });

  const deleteMeasurementMutation = useMutation({
    mutationFn: (id: string) => api.deleteBodyMeasurement(id),
    onSuccess: () => {
      haptics.success();
      queryClient.invalidateQueries({ queryKey: ['bodyMeasurements'] });
    },
    onError: (err) => {
      haptics.error();
      Alert.alert("Couldn't delete entry", extractErrorMessage(err));
    },
  });

  // Sorted Weights: Oldest to newest for trajectory chart, newest to oldest for history list
  const chronologicalWeights = useMemo(() => {
    return [...weights].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );
  }, [weights]);

  const recentWeights = useMemo(() => {
    return [...weights].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
  }, [weights]);

  // Target and stats
  const currentWeight = recentWeights[0]?.weight_kg ?? user?.profile?.weight_kg ?? null;
  const startWeight = chronologicalWeights[0]?.weight_kg ?? null;
  const targetWeight =
    dashboardStats?.journey?.target_weight ||
    dashboardStats?.journey_pacing?.target_weight ||
    null;

  const weightDelta = useMemo(() => {
    if (currentWeight == null || startWeight == null || chronologicalWeights.length <= 1) {
      return null;
    }
    const diff = currentWeight - startWeight;
    return Number(diff.toFixed(2));
  }, [currentWeight, startWeight, chronologicalWeights.length]);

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
        <ScreenHeader
          eyebrow="Analytics & History"
          title="Progress"
          right={
            activeTab === 'ACHIEVEMENTS' ? undefined : (
            <PressableScale
                haptic="selection"
                onPress={() => {
                  if (activeTab === 'NUTRITION') {
                    router.push('/meal/add');
                  } else if (activeTab === 'MEASUREMENTS') {
                    setIsLoggingMeasurement((v) => !v);
                  } else if (activeTab === 'PRS') {
                    setIsLoggingPr((v) => !v);
                  } else if (activeTab === 'BURN') {
                    router.push('/workout/log');
                  } else {
                    setIsLoggingWeight((v) => !v);
                  }
                }}
                style={styles.headerAddBtn}
                accessibilityLabel={
                  activeTab === 'NUTRITION'
                    ? 'Log food'
                    : activeTab === 'MEASUREMENTS'
                    ? 'Log measurement'
                    : activeTab === 'PRS'
                    ? 'Log personal record'
                    : activeTab === 'BURN'
                    ? 'Log workout'
                    : 'Log weight'
                }
              >
                <Plus size={20} color="#FFFFFF" strokeWidth={2.4} />
              </PressableScale>
            )
          }
        />

        {/* Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
          style={styles.tabsScroller}
        >
          {TABS.map((tab) => {
            const active = tab.key === activeTab;
            const Icon = tab.icon;
            return (
              <PressableScale
                key={tab.key}
                onPress={() => {
                  haptics.selection();
                  setActiveTab(tab.key);
                }}
                style={[styles.tabItem, active && styles.tabItemActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${tab.label} tab`}
              >
                <Icon
                  size={15}
                  color={active ? colors.primaryLight : colors.textMuted}
                  strokeWidth={active ? 2.4 : 1.8}
                />
                <Text
                  style={[styles.tabLabel, active && styles.tabLabelActive]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </PressableScale>
            );
          })}
        </ScrollView>

        {activeTab === 'WEIGHT' && (
          <WeightSection
            chronologicalWeights={chronologicalWeights}
            recentWeights={recentWeights}
            currentWeight={currentWeight}
            startWeight={startWeight}
            targetWeight={targetWeight}
            weightDelta={weightDelta}
            isLogging={isLoggingWeight}
            setIsLogging={setIsLoggingWeight}
            newWeight={newWeight}
            setNewWeight={setNewWeight}
            weightDate={weightDate}
            setWeightDate={setWeightDate}
            onSave={() => logWeightMutation.mutate()}
            isSaving={logWeightMutation.isPending}
            onDelete={confirmDeleteWeight}
            isLoading={isWeightsLoading}
            isError={isWeightsError}
            onRetry={refetchWeights}
          />
        )}

        {activeTab === 'PHOTOS' && (
          <ProgressPhotoGallery
            groups={photoGroups}
            isLoading={isPhotosLoading}
            onRefresh={refetchPhotos}
            currentWeight={currentWeight}
            autoOpenUpload={quickAdd === 'photo'}
          />
        )}

        {activeTab === 'NUTRITION' && (
          <NutritionProgressSection
            nutritionHistory={nutritionHistory}
            weights={chronologicalWeights}
            isLoading={isNutritionLoading}
            onNavigateToNutrition={() => router.push('/(tabs)/nutrition')}
          />
        )}

        {activeTab === 'BURN' && (
          <CalorieBurnSection
            dashboardStats={dashboardStats}
            history={calorieBurnHistory?.history}
            isLoading={isCalorieBurnLoading && !calorieBurnHistory}
          />
        )}

        {activeTab === 'PRS' && (
          <PrsSection
            prs={filteredPrs}
            allPrsCount={prs.length}
            search={prSearch}
            setSearch={setPrSearch}
            selectedMuscle={selectedMuscle}
            setSelectedMuscle={setSelectedMuscle}
            isLoading={isPrsLoading}
            onCelebratePr={(prData) => setCelebratingPr(prData)}
            isLogging={isLoggingPr}
            setIsLogging={setIsLoggingPr}
            exerciseQuery={prExerciseQuery}
            setExerciseQuery={setPrExerciseQuery}
            searchedExercises={searchedExercises}
            selectedExercise={selectedExercise}
            setSelectedExercise={setSelectedExercise}
            prWeight={prWeight}
            setPrWeight={setPrWeight}
            prReps={prReps}
            setPrReps={setPrReps}
            prDate={prDate}
            setPrDate={setPrDate}
            onSavePr={() => logPrMutation.mutate()}
            isSavingPr={logPrMutation.isPending}
          />
        )}

        {activeTab === 'ACHIEVEMENTS' && (
          <AchievementsSection
            dashboardStats={dashboardStats}
            prs={prs}
            nutritionHistory={nutritionHistory}
            isLoading={isPrsLoading && !dashboardStats}
          />
        )}

        {activeTab === 'MEASUREMENTS' && (
          <MeasurementsSection
            measurements={measurements}
            isLogging={isLoggingMeasurement}
            setIsLogging={setIsLoggingMeasurement}
            date={mDate}
            setDate={setMDate}
            waist={mWaist}
            setWaist={setMWaist}
            chest={mChest}
            setChest={setMChest}
            arms={mArms}
            setArms={setMArms}
            hips={mHips}
            setHips={setMHips}
            thighs={mThighs}
            setThighs={setMThighs}
            notes={mNotes}
            setNotes={setMNotes}
            onSave={() => logMeasurementMutation.mutate()}
            isSaving={logMeasurementMutation.isPending}
            onDelete={(id) => {
              haptics.warning();
              Alert.alert('Delete measurement entry?', 'This action cannot be undone.', [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: () => deleteMeasurementMutation.mutate(id),
                },
              ]);
            }}
            isLoading={isMeasurementsLoading}
          />
        )}
      </ScrollView>

      {/* PR Celebration Moment Modal */}
      <PrCelebrationModal
        visible={!!celebratingPr}
        pr={celebratingPr}
        onClose={() => setCelebratingPr(null)}
      />
    </SafeAreaView>
  );
}

// ==========================================
// 1. WEIGHT SECTION & SVG CHART
// ==========================================

function WeightSection({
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
        <ImageBackground
          source={require('../../assets/mobile-card-wave.jpg')}
          style={styles.heroBanner}
          imageStyle={styles.heroBgImage}
          resizeMode="cover"
        >
          <View style={styles.heroScrim} />
          <View style={styles.heroInner}>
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
          </View>
        </ImageBackground>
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
                <ReanimatedSwipeable
                  key={w.id}
                  friction={2}
                  rightThreshold={48}
                  overshootRight={false}
                  onSwipeableOpen={(direction) => {
                    if (direction === 'left') {
                      haptics.medium();
                      onDelete(w.id, `${w.weight_kg} kg on ${w.date}`);
                    }
                  }}
                  renderRightActions={() => (
                    <View style={styles.swipeDelete}>
                      <Trash2 size={18} color="#FFFFFF" />
                      <Text style={styles.swipeDeleteText}>Delete</Text>
                    </View>
                  )}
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
                </ReanimatedSwipeable>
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

type TimeframeScope = '1W' | '1M' | '3M' | '6M' | '1Y' | 'ALL';
const WEIGHT_PERIOD_OPTIONS: { value: TimeframeScope; label: string }[] = [
  { value: '1W', label: '1W' },
  { value: '1M', label: '1M' },
  { value: '3M', label: '3M' },
  { value: '6M', label: '6M' },
  { value: '1Y', label: '1Y' },
  { value: 'ALL', label: 'ALL' },
];


// ==========================================
// 2. PR RECORDS SECTION (WITH CELEBRATION & LOGGING)
// ==========================================

function PrsSection({
  prs,
  allPrsCount,
  search,
  setSearch,
  selectedMuscle,
  setSelectedMuscle,
  isLoading,
  onCelebratePr,
  isLogging,
  setIsLogging,
  exerciseQuery,
  setExerciseQuery,
  searchedExercises,
  selectedExercise,
  setSelectedExercise,
  prWeight,
  setPrWeight,
  prReps,
  setPrReps,
  prDate,
  setPrDate,
  onSavePr,
  isSavingPr,
}: {
  prs: PersonalRecord[];
  allPrsCount: number;
  search: string;
  setSearch: (v: string) => void;
  selectedMuscle: string;
  setSelectedMuscle: (v: string) => void;
  isLoading: boolean;
  onCelebratePr: (pr: PrCelebrationData) => void;
  isLogging: boolean;
  setIsLogging: (v: boolean) => void;
  exerciseQuery: string;
  setExerciseQuery: (v: string) => void;
  searchedExercises: any[];
  selectedExercise: { id: string; name: string } | null;
  setSelectedExercise: (ex: { id: string; name: string } | null) => void;
  prWeight: string;
  setPrWeight: (v: string) => void;
  prReps: string;
  setPrReps: (v: string) => void;
  prDate: string;
  setPrDate: (v: string) => void;
  onSavePr: () => void;
  isSavingPr: boolean;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [showAllPrs, setShowAllPrs] = useState(false);
  const [prCardFocus, setPrCardFocus] = useState<'ALL' | 'CHARTS' | 'RECORDS'>('ALL');
  const visiblePrs = showAllPrs ? prs : prs.slice(0, HISTORY_PAGE_SIZE);

  const topLiftsChartData: HBarDatum[] = useMemo(
    () =>
      [...prs]
        .sort((a, b) => (b.estimated_one_rep_max || b.max_weight_kg) - (a.estimated_one_rep_max || a.max_weight_kg))
        .slice(0, 6)
        .map((pr) => ({
          key: pr.id,
          label: pr.exercise_name,
          sublabel: `${pr.max_weight_kg} kg × ${pr.reps}`,
          value: Math.round(pr.estimated_one_rep_max || pr.max_weight_kg),
        })),
    [prs]
  );

  const muscleChartData: HBarDatum[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const pr of prs) {
      const muscle = pr.primary_muscle || 'Other';
      counts.set(muscle, (counts.get(muscle) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([muscle, count]) => ({ key: muscle, label: muscle, value: count }));
  }, [prs]);

  // Strength progression: estimated-1RM growth over time for a selected exercise.
  const exerciseOptions = useMemo(() => {
    const seen = new Map<string, { value: string; label: string; est: number }>();
    for (const pr of prs) {
      if (!seen.has(pr.exercise)) {
        seen.set(pr.exercise, {
          value: pr.exercise,
          label: pr.exercise_name,
          est: pr.estimated_one_rep_max || pr.max_weight_kg,
        });
      }
    }
    return [...seen.values()].sort((a, b) => b.est - a.est).map(({ value, label }) => ({ value, label }));
  }, [prs]);

  const [trendExerciseId, setTrendExerciseId] = useState<string | null>(null);
  const activeExerciseId = trendExerciseId ?? exerciseOptions[0]?.value ?? null;
  const activeExerciseLabel = exerciseOptions.find((o) => o.value === activeExerciseId)?.label ?? '';

  const { data: prTrend = [] } = useQuery({
    queryKey: ['prTrend', activeExerciseId],
    queryFn: () => api.getPersonalRecordTrend(activeExerciseId as string),
    enabled: !!activeExerciseId,
  });

  const trendChartData = useMemo(
    () => prTrend.map((p) => ({ value: p.estimated_one_rep_max, date: p.date })),
    [prTrend]
  );

  // Training volume growth: total kg lifted per session, over time.
  const [volumePeriod, setVolumePeriod] = useState<TimeframeScope>('3M');
  const { data: allSessions = [] } = useQuery({
    queryKey: ['allWorkoutSessions'],
    queryFn: () => api.getAllWorkoutSessions(),
  });

  const volumeChartData = useMemo(() => {
    const chrono = [...allSessions]
      .filter((s) => s.started_at)
      .sort((a, b) => new Date(a.started_at).getTime() - new Date(b.started_at).getTime());
    if (chrono.length === 0 || volumePeriod === 'ALL') {
      return chrono.map((s) => ({ value: Math.round(s.total_volume_kg || 0), date: s.started_at }));
    }
    const daysMap: Record<TimeframeScope, number> = { '1W': 7, '1M': 30, '3M': 90, '6M': 180, '1Y': 365, ALL: 99999 };
    const now = new Date();
    const cutoffTime = now.getTime() - daysMap[volumePeriod] * 24 * 60 * 60 * 1000;
    const filtered = chrono.filter((s) => new Date(s.started_at).getTime() >= cutoffTime);
    return (filtered.length > 0 ? filtered : chrono).map((s) => ({
      value: Math.round(s.total_volume_kg || 0),
      date: s.started_at,
    }));
  }, [allSessions, volumePeriod]);

  const showPrCharts = prCardFocus === 'ALL' || prCardFocus === 'CHARTS';
  const showPrRecords = prCardFocus === 'ALL' || prCardFocus === 'RECORDS';

  return (
    <View style={styles.sectionWrap}>
      {/* PR Card Management Bar */}
      <View style={styles.cardManagerBar}>
        {(
          [
            { key: 'ALL', label: 'All Cards' },
            { key: 'CHARTS', label: 'Analytics' },
            { key: 'RECORDS', label: `PR List (${prs.length})` },
          ] as const
        ).map((item) => {
          const active = prCardFocus === item.key;
          return (
            <PressableScale
              key={item.key}
              haptic="selection"
              onPress={() => setPrCardFocus(item.key)}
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

      {/* Strength Progression Chart */}
      {showPrCharts && exerciseOptions.length > 0 && (
        <Animated.View entering={enter(0)}>
          <Card elevated style={styles.chartCard}>
            <View style={styles.cardHeader}>
              <View>
                <Text style={styles.cardEyebrow}>Strength Progression</Text>
                <Text style={styles.cardTitle}>{activeExerciseLabel} — Est. 1RM</Text>
              </View>
              <Badge label={`${trendChartData.length} log${trendChartData.length === 1 ? '' : 's'}`} tone="emerald" />
            </View>

            <View style={styles.periodFilterWrap}>
              <PeriodFilter
                options={exerciseOptions}
                value={activeExerciseId ?? ''}
                onChange={setTrendExerciseId}
                size="sm"
                accessibilityLabel="Exercise for strength progression chart"
              />
            </View>

            <LineChart
              data={trendChartData}
              color={colors.primaryLight}
              unit=" kg"
              emptyState={{
                icon: <TrendingUp size={24} color={colors.textMuted} />,
                title: 'Not enough history yet',
                subtitle: 'Log more sets of this exercise to see your 1RM grow over time.',
              }}
              accessibilityLabel={`${activeExerciseLabel} estimated one-rep max trend`}
            />
          </Card>
        </Animated.View>
      )}

      {/* Training Volume Chart */}
      {showPrCharts && volumeChartData.length > 0 && (
        <Animated.View entering={enter(1)}>
          <Card elevated style={styles.chartCard}>
            <View style={styles.cardHeader}>
              <View>
                <Text style={styles.cardEyebrow}>Training Load</Text>
                <Text style={styles.cardTitle}>Volume Over Time</Text>
              </View>
              <Badge label={`${volumeChartData.length} session${volumeChartData.length === 1 ? '' : 's'}`} tone="cyan" />
            </View>

            <View style={styles.periodFilterWrap}>
              <PeriodFilter
                options={WEIGHT_PERIOD_OPTIONS}
                value={volumePeriod}
                onChange={setVolumePeriod}
                size="sm"
                accessibilityLabel="Training volume chart period"
              />
            </View>

            <LineChart
              data={volumeChartData}
              color={colors.cyan}
              unit=" kg"
              emptyState={{
                icon: <TrendingUp size={24} color={colors.textMuted} />,
                title: 'No sessions logged yet',
                subtitle: 'Complete a workout to start tracking your total volume.',
              }}
              accessibilityLabel="Total workout volume trend"
            />
          </Card>
        </Animated.View>
      )}

      {/* Top Lifts Chart */}
      {showPrCharts && prs.length > 0 && (
        <Animated.View entering={enter(0)}>
          <Card elevated style={styles.chartCard}>
            <View style={styles.cardHeader}>
              <View>
                <Text style={styles.cardEyebrow}>Strength Ranking</Text>
                <Text style={styles.cardTitle}>Top Lifts by Est. 1RM</Text>
              </View>
              <Badge label={`Top ${topLiftsChartData.length}`} tone="amber" />
            </View>
            <HBarChart
              data={topLiftsChartData}
              color={colors.amber}
              unit=" kg"
              formatValue={(v) => `${Math.round(v)}`}
              accessibilityLabel="Top lifts by estimated one-rep max"
            />
          </Card>
        </Animated.View>
      )}

      {showPrCharts && muscleChartData.length > 1 && (
        <Animated.View entering={enter(1)}>
          <Card elevated style={styles.chartCard}>
            <View style={styles.cardHeader}>
              <View>
                <Text style={styles.cardEyebrow}>Training Balance</Text>
                <Text style={styles.cardTitle}>Records by Muscle Group</Text>
              </View>
              <Badge label={`${allPrsCount} PRs`} tone="slate" />
            </View>
            <HBarChart
              data={muscleChartData}
              color={colors.cyan}
              formatValue={(v) => `${v}`}
              accessibilityLabel="Personal records by muscle group"
            />
          </Card>
        </Animated.View>
      )}

      {/* Search and Filters */}
      <Animated.View entering={enter(0)}>
        <View style={styles.searchBar}>
          <Search size={16} color={colors.textMuted} />
          <TextInput
            placeholder="Search exercises or muscles..."
            placeholderTextColor={colors.textMuted}
            value={search}
            onChangeText={setSearch}
            style={styles.searchInput}
          />
          {search ? (
            <PressableScale onPress={() => setSearch('')}>
              <X size={16} color={colors.textMuted} />
            </PressableScale>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterChipRow}
        >
          {MUSCLE_FILTERS.map((cat) => {
            const active = selectedMuscle === cat;
            return (
              <PressableScale
                key={cat}
                haptic="selection"
                onPress={() => setSelectedMuscle(cat)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {cat}
                </Text>
              </PressableScale>
            );
          })}
        </ScrollView>
      </Animated.View>

      {/* Manual PR Recording Card Form */}
      {isLogging && (
        <Animated.View entering={enter(1)}>
          <Card elevated highlighted style={styles.logPrCard}>
            <View style={styles.formHeader}>
              <View style={styles.formTitleRow}>
                <Trophy size={18} color="#F59E0B" />
                <Text style={styles.formTitle}>Record New Personal Record</Text>
              </View>
              <PressableScale onPress={() => setIsLogging(false)}>
                <X size={18} color={colors.textMuted} />
              </PressableScale>
            </View>

            {/* Exercise Search & Selection */}
            <Text style={styles.prFieldLabel}>Exercise</Text>
            {selectedExercise ? (
              <View style={styles.selectedExercisePill}>
                <Text style={styles.selectedExerciseName}>{selectedExercise.name}</Text>
                <PressableScale onPress={() => setSelectedExercise(null)}>
                  <X size={16} color={colors.textMuted} />
                </PressableScale>
              </View>
            ) : (
              <View>
                <TextInput
                  placeholder="Type to search exercise (e.g. Bench, Squat)..."
                  placeholderTextColor={colors.textMuted}
                  value={exerciseQuery}
                  onChangeText={setExerciseQuery}
                  style={styles.prInput}
                />
                {searchedExercises.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.exerciseChipsScroll}
                  >
                    {searchedExercises.slice(0, 6).map((ex: any) => (
                      <PressableScale
                        key={ex.id}
                        onPress={() => {
                          setSelectedExercise({ id: ex.id, name: ex.name });
                          setExerciseQuery('');
                        }}
                        style={styles.exerciseChip}
                      >
                        <Text style={styles.exerciseChipText}>{ex.name}</Text>
                      </PressableScale>
                    ))}
                  </ScrollView>
                )}
              </View>
            )}

            <View style={styles.prInputsRow}>
              <View style={styles.flex2}>
                <Text style={styles.prFieldLabel}>Max Weight (kg)</Text>
                <TextInput
                  placeholder="e.g. 100"
                  placeholderTextColor={colors.textMuted}
                  value={prWeight}
                  onChangeText={setPrWeight}
                  keyboardType="decimal-pad"
                  style={styles.prInput}
                />
              </View>
              <View style={styles.flex1}>
                <Text style={styles.prFieldLabel}>Reps</Text>
                <TextInput
                  placeholder="e.g. 5"
                  placeholderTextColor={colors.textMuted}
                  value={prReps}
                  onChangeText={setPrReps}
                  keyboardType="number-pad"
                  style={styles.prInput}
                />
              </View>
              <View style={styles.flex2}>
                <Text style={styles.prFieldLabel}>Date</Text>
                <TextInput
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.textMuted}
                  value={prDate}
                  onChangeText={setPrDate}
                  style={styles.prInput}
                />
              </View>
            </View>

            <Button
              title="Save &amp; Celebrate PR"
              size="md"
              loading={isSavingPr}
              onPress={onSavePr}
              icon={<Sparkles size={16} color="#FFFFFF" />}
              iconPosition="right"
              style={styles.savePrBtn}
            />
          </Card>
        </Animated.View>
      )}

      {/* PR Cards Grid/List */}
      {showPrRecords && (
      <Animated.View entering={enter(1)}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>
            Personal Records ({prs.length})
          </Text>
          {!isLogging && (
            <PressableScale
              haptic="selection"
              onPress={() => setIsLogging(true)}
              style={styles.quickAddLink}
            >
              <Plus size={14} color={colors.primaryLight} />
              <Text style={styles.quickAddLinkText}>Log PR</Text>
            </PressableScale>
          )}
        </View>

        {prs.length === 0 ? (
          <EmptyState
            icon={<Trophy size={28} color={colors.warning} />}
            title="No records found"
            description={
              allPrsCount === 0
                ? 'Complete workouts with compound or isolation lifts, or tap Log PR above to record your personal bests!'
                : 'No PR matches your filter query.'
            }
          />
        ) : (
          <View style={styles.prList}>
            {visiblePrs.map((pr, idx) => (
              <Animated.View
                key={pr.id}
                entering={FadeInDown.delay(Math.min(idx, 8) * 50).duration(300)}
                layout={LinearTransition.duration(220)}
              >
                <PressableScale
                  haptic="selection"
                  onPress={() =>
                    onCelebratePr({
                      exercise_name: pr.exercise_name,
                      max_weight_kg: pr.max_weight_kg,
                      reps: pr.reps,
                      estimated_one_rep_max: pr.estimated_one_rep_max,
                      achieved_at: pr.achieved_at,
                      primary_muscle: pr.primary_muscle,
                    })
                  }
                  accessibilityLabel={`Celebrate PR for ${pr.exercise_name}`}
                >
                  <Card elevated style={styles.prItemCard}>
                    <View style={styles.prHeader}>
                      <View style={styles.prIconBox}>
                        <Trophy size={18} color={colors.warning} />
                      </View>
                      <View style={styles.prHeaderInfo}>
                        <Text style={styles.prExerciseName} numberOfLines={1}>
                          {pr.exercise_name}
                        </Text>
                        <Text style={styles.prMuscle}>{pr.primary_muscle || 'Compound'}</Text>
                      </View>
                      <View style={styles.prBadgeWrapper}>
                        <Text style={styles.prE1rmLabel}>Est. 1RM</Text>
                        <Text style={styles.prE1rmValue}>
                          {Math.round(pr.estimated_one_rep_max || pr.max_weight_kg)}
                          <Text style={styles.prStatUnit}> kg</Text>
                        </Text>
                      </View>
                    </View>

                    <View style={styles.prStatsRow}>
                      <View style={styles.prStatCol}>
                        <Text style={styles.prStatLabel}>Max Weight</Text>
                        <Text style={styles.prStatVal}>
                          {pr.max_weight_kg} <Text style={styles.prStatUnit}>kg</Text>
                        </Text>
                      </View>

                      <View style={styles.prDivider} />

                      <View style={styles.prStatCol}>
                        <Text style={styles.prStatLabel}>Reps</Text>
                        <Text style={styles.prStatVal}>
                          {pr.reps} <Text style={styles.prStatUnit}>reps</Text>
                        </Text>
                      </View>

                      <View style={styles.prDivider} />

                      <View style={styles.prStatCol}>
                        <Text style={styles.prStatLabel}>Date</Text>
                        <Text style={styles.prStatValDate}>
                          {pr.achieved_at ? formatShortDate(pr.achieved_at) : '--'}
                        </Text>
                      </View>
                    </View>
                  </Card>
                </PressableScale>
              </Animated.View>
            ))}
          </View>
        )}

        {prs.length > HISTORY_PAGE_SIZE && (
          <PressableScale
            haptic="selection"
            onPress={() => setShowAllPrs((v) => !v)}
            style={styles.showMoreBtn}
            accessibilityLabel={showAllPrs ? 'Show fewer records' : 'Show all records'}
          >
            <Text style={styles.showMoreText}>
              {showAllPrs ? 'Show less' : `Show all ${prs.length} records`}
            </Text>
            {showAllPrs ? (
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

// ==========================================
// 3. BODY MEASUREMENTS SECTION
// ==========================================

type MeasurementSite = 'waist' | 'chest' | 'arms' | 'hips' | 'thighs';
// Recomposition convention: a shrinking waist/hips and growing chest/arms are progress.
// Thighs can go either way depending on the goal, so they stay neutral.
const MEASUREMENT_SITES: {
  key: MeasurementSite;
  label: string;
  field: keyof BodyMeasurement;
  better: 'down' | 'up' | null;
}[] = [
  { key: 'waist', label: 'Waist', field: 'waist_cm', better: 'down' },
  { key: 'chest', label: 'Chest', field: 'chest_cm', better: 'up' },
  { key: 'arms', label: 'Arms', field: 'arms_cm', better: 'up' },
  { key: 'hips', label: 'Hips', field: 'hips_cm', better: 'down' },
  { key: 'thighs', label: 'Thighs', field: 'thighs_cm', better: null },
];
const MEASUREMENT_SITE_OPTIONS = MEASUREMENT_SITES.map((s) => ({ value: s.key, label: s.label }));

type MeasurementPeriod = '3M' | '6M' | '1Y' | 'ALL';
const MEASUREMENT_PERIOD_OPTIONS: { value: MeasurementPeriod; label: string }[] = [
  { value: '3M', label: '3M' },
  { value: '6M', label: '6M' },
  { value: '1Y', label: '1Y' },
  { value: 'ALL', label: 'ALL' },
];

function MeasurementsSection({
  measurements,
  isLogging,
  setIsLogging,
  date,
  setDate,
  waist,
  setWaist,
  chest,
  setChest,
  arms,
  setArms,
  hips,
  setHips,
  thighs,
  setThighs,
  notes,
  setNotes,
  onSave,
  isSaving,
  onDelete,
  isLoading,
}: {
  measurements: BodyMeasurement[];
  isLogging: boolean;
  setIsLogging: (v: boolean) => void;
  date: string;
  setDate: (v: string) => void;
  waist: string;
  setWaist: (v: string) => void;
  chest: string;
  setChest: (v: string) => void;
  arms: string;
  setArms: (v: string) => void;
  hips: string;
  setHips: (v: string) => void;
  thighs: string;
  setThighs: (v: string) => void;
  notes: string;
  setNotes: (v: string) => void;
  onSave: () => void;
  isSaving: boolean;
  onDelete: (id: string) => void;
  isLoading: boolean;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [showAllLogs, setShowAllLogs] = useState(false);
  const [mCardFocus, setMCardFocus] = useState<'ALL' | 'CHARTS' | 'LOGS'>('ALL');
  const visibleMeasurements = showAllLogs
    ? measurements
    : measurements.slice(0, HISTORY_PAGE_SIZE);
  // Sort oldest to newest for delta calculations
  const chrono = useMemo(() => {
    return [...measurements].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );
  }, [measurements]);

  // Key site delta calculations
  const calculateDelta = (key: keyof BodyMeasurement) => {
    const list = chrono.filter((m) => m[key] != null);
    if (list.length === 0) return null;
    const first = list[0][key] as number;
    const latest = list[list.length - 1][key] as number;
    const delta = Math.round((latest - first) * 10) / 10;
    return { first, latest, delta };
  };

  const changeChartData: HBarDatum[] = MEASUREMENT_SITES.flatMap((site) => {
    const d = calculateDelta(site.field);
    if (!d) return [];
    const improving = site.better === 'down' ? d.delta < 0 : site.better === 'up' ? d.delta > 0 : null;
    return [
      {
        key: site.key,
        label: site.label,
        sublabel: `${d.latest} cm now`,
        value: d.delta,
        color:
          d.delta === 0 || improving == null
            ? colors.cyan
            : improving
              ? colors.primaryLight
              : colors.amber,
      },
    ];
  });

  const [measurementSite, setMeasurementSite] = useState<MeasurementSite>('waist');
  const [measurementPeriod, setMeasurementPeriod] = useState<MeasurementPeriod>('ALL');
  const siteConfig = MEASUREMENT_SITES.find((s) => s.key === measurementSite)!;

  const scopedMeasurements = useMemo(() => {
    if (chrono.length === 0) return [];
    if (measurementPeriod === 'ALL' || chrono.length <= 1) return chrono;
    const now = new Date();
    const daysMap: Record<MeasurementPeriod, number> = { '3M': 90, '6M': 180, '1Y': 365, ALL: 99999 };
    const cutoffTime = now.getTime() - daysMap[measurementPeriod] * 24 * 60 * 60 * 1000;
    const filtered = chrono.filter((m) => new Date(m.date).getTime() >= cutoffTime);
    return filtered.length > 0 ? filtered : chrono;
  }, [chrono, measurementPeriod]);

  const siteChartData = useMemo(
    () =>
      scopedMeasurements
        .filter((m) => m[siteConfig.field] != null)
        .map((m) => ({ value: m[siteConfig.field] as number, date: m.date })),
    [scopedMeasurements, siteConfig]
  );

  const showMeasureCharts = mCardFocus === 'ALL' || mCardFocus === 'CHARTS';
  const showMeasureLogs = mCardFocus === 'ALL' || mCardFocus === 'LOGS';

  return (
    <View style={styles.sectionWrap}>
      {/* Measurements Card Management Bar */}
      <View style={styles.cardManagerBar}>
        {(
          [
            { key: 'ALL', label: 'All Cards' },
            { key: 'CHARTS', label: 'Charts' },
            { key: 'LOGS', label: `Logbook (${measurements.length})` },
          ] as const
        ).map((item) => {
          const active = mCardFocus === item.key;
          return (
            <PressableScale
              key={item.key}
              haptic="selection"
              onPress={() => setMCardFocus(item.key)}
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

      {showMeasureCharts && changeChartData.length > 0 && (
        <Animated.View entering={enter(0)}>
          <Card elevated style={styles.chartCard}>
            <View style={styles.cardHeader}>
              <View>
                <Text style={styles.cardEyebrow}>Circumferences</Text>
                <Text style={styles.cardTitle}>Change Since First Log</Text>
              </View>
              <Badge label={`${measurements.length} logs`} tone="cyan" />
            </View>
            <HBarChart
              data={changeChartData}
              signed
              unit=" cm"
              accessibilityLabel="Change in each body measurement since the first log"
            />
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: colors.primaryLight }]} />
                <Text style={styles.legendText}>Progress</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: colors.amber }]} />
                <Text style={styles.legendText}>Opposite way</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: colors.cyan }]} />
                <Text style={styles.legendText}>Neutral</Text>
              </View>
            </View>
          </Card>
        </Animated.View>
      )}

      {/* Trend Chart */}
      {showMeasureCharts && (
      <Animated.View entering={enter(1)}>
        <Card elevated style={styles.chartCard}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.cardEyebrow}>Body Composition</Text>
              <Text style={styles.cardTitle}>{siteConfig.label} Over Time</Text>
            </View>
            <Badge
              label={`${siteChartData.length} log${siteChartData.length === 1 ? '' : 's'}`}
              tone="cyan"
            />
          </View>

          <View style={styles.periodFilterWrap}>
            <PeriodFilter
              options={MEASUREMENT_SITE_OPTIONS}
              value={measurementSite}
              onChange={setMeasurementSite}
              accessibilityLabel="Measurement site"
            />
          </View>

          <View style={styles.periodFilterWrap}>
            <PeriodFilter
              options={MEASUREMENT_PERIOD_OPTIONS}
              value={measurementPeriod}
              onChange={setMeasurementPeriod}
              size="sm"
              accessibilityLabel="Measurement chart period"
            />
          </View>

          <LineChart
            data={siteChartData}
            color={colors.cyan}
            unit="cm"
            emptyState={{
              icon: <Ruler size={24} color={colors.textMuted} />,
              title: `No ${siteConfig.label.toLowerCase()} measurements yet`,
              subtitle: 'Log tape measurements to see your trend here.',
            }}
            accessibilityLabel={`${siteConfig.label} measurement trend chart`}
          />
        </Card>
      </Animated.View>
      )}

      {/* Collapsible Measurement Logger */}
      {isLogging && (
        <Animated.View entering={enter(1)}>
          <Card elevated highlighted style={styles.logFormCard}>
            <View style={styles.formHeader}>
              <Text style={styles.formTitle}>Record Circumferences (cm)</Text>
              <PressableScale onPress={() => setIsLogging(false)}>
                <X size={18} color={colors.textMuted} />
              </PressableScale>
            </View>

            <Input
              label="Date (YYYY-MM-DD)"
              value={date}
              onChangeText={setDate}
              containerStyle={styles.formInputSpacing}
            />

            <View style={styles.formRow}>
              <Input
                label="Waist (cm)"
                keyboardType="decimal-pad"
                value={waist}
                onChangeText={setWaist}
                containerStyle={styles.half}
              />
              <Input
                label="Chest (cm)"
                keyboardType="decimal-pad"
                value={chest}
                onChangeText={setChest}
                containerStyle={styles.half}
              />
            </View>

            <View style={styles.formRow}>
              <Input
                label="Arms (cm)"
                keyboardType="decimal-pad"
                value={arms}
                onChangeText={setArms}
                containerStyle={styles.half}
              />
              <Input
                label="Hips (cm)"
                keyboardType="decimal-pad"
                value={hips}
                onChangeText={setHips}
                containerStyle={styles.half}
              />
            </View>

            <View style={styles.formRow}>
              <Input
                label="Thighs (cm)"
                keyboardType="decimal-pad"
                value={thighs}
                onChangeText={setThighs}
                containerStyle={styles.half}
              />
              <Input
                label="Notes"
                placeholder="Optional notes"
                value={notes}
                onChangeText={setNotes}
                containerStyle={styles.half}
              />
            </View>

            <Button
              title="Save Measurements"
              size="md"
              loading={isSaving}
              onPress={onSave}
              style={styles.saveBtn}
            />
          </Card>
        </Animated.View>
      )}

      {/* Measurement Logs List */}
      {showMeasureLogs && (
      <Animated.View entering={enter(2)} style={styles.historyWrap}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Measurement Logbook</Text>
          {!isLogging && (
            <PressableScale
              haptic="selection"
              onPress={() => setIsLogging(true)}
              style={styles.quickAddLink}
            >
              <Plus size={14} color={colors.primaryLight} />
              <Text style={styles.quickAddLinkText}>Add Measures</Text>
            </PressableScale>
          )}
        </View>

        {measurements.length === 0 ? (
          <EmptyState
            icon={<Ruler size={28} color={colors.cyan} />}
            title="No tape measurements yet"
            description="Log tape circumferences (waist, arms, chest) every 2–4 weeks to monitor muscular hypertrophy and fat loss."
            action={
              <Button
                title="Log First Measurements"
                icon={<Plus size={16} color="#FFFFFF" />}
                iconPosition="left"
                onPress={() => setIsLogging(true)}
              />
            }
          />
        ) : (
          <View style={styles.mLogList}>
            {visibleMeasurements.map((entry) => (
              <ReanimatedSwipeable
                key={entry.id}
                friction={2}
                rightThreshold={48}
                overshootRight={false}
                onSwipeableOpen={(direction) => {
                  if (direction === 'left') {
                    haptics.medium();
                    onDelete(entry.id);
                  }
                }}
                renderRightActions={() => (
                  <View style={styles.swipeDelete}>
                    <Trash2 size={18} color="#FFFFFF" />
                    <Text style={styles.swipeDeleteText}>Delete</Text>
                  </View>
                )}
              >
              <Card elevated style={styles.mLogCard}>
                <View style={styles.mLogHeader}>
                  <View style={styles.historyDateBox}>
                    <Calendar size={14} color={colors.cyan} />
                    <Text style={styles.historyDate}>{formatDayLabel(entry.date)}</Text>
                  </View>
                  <PressableScale
                    haptic="medium"
                    onPress={() => onDelete(entry.id)}
                    style={styles.historyDeleteBtn}
                  >
                    <Trash2 size={16} color={colors.textMuted} />
                  </PressableScale>
                </View>

                <View style={styles.mPillGrid}>
                  {entry.waist_cm != null && (
                    <View style={styles.mPill}>
                      <Text style={styles.mPillLabel}>Waist</Text>
                      <Text style={styles.mPillVal}>{entry.waist_cm} cm</Text>
                    </View>
                  )}
                  {entry.chest_cm != null && (
                    <View style={styles.mPill}>
                      <Text style={styles.mPillLabel}>Chest</Text>
                      <Text style={styles.mPillVal}>{entry.chest_cm} cm</Text>
                    </View>
                  )}
                  {entry.arms_cm != null && (
                    <View style={styles.mPill}>
                      <Text style={styles.mPillLabel}>Arms</Text>
                      <Text style={styles.mPillVal}>{entry.arms_cm} cm</Text>
                    </View>
                  )}
                  {entry.thighs_cm != null && (
                    <View style={styles.mPill}>
                      <Text style={styles.mPillLabel}>Thighs</Text>
                      <Text style={styles.mPillVal}>{entry.thighs_cm} cm</Text>
                    </View>
                  )}
                  {entry.hips_cm != null && (
                    <View style={styles.mPill}>
                      <Text style={styles.mPillLabel}>Hips</Text>
                      <Text style={styles.mPillVal}>{entry.hips_cm} cm</Text>
                    </View>
                  )}
                </View>

                {entry.notes ? (
                  <Text style={styles.mNotesText}>“{entry.notes}”</Text>
                ) : null}
              </Card>
              </ReanimatedSwipeable>
            ))}
          </View>
        )}

        {measurements.length > HISTORY_PAGE_SIZE && (
          <PressableScale
            haptic="selection"
            onPress={() => setShowAllLogs((v) => !v)}
            style={styles.showMoreBtn}
            accessibilityLabel={showAllLogs ? 'Show fewer entries' : 'Show all entries'}
          >
            <Text style={styles.showMoreText}>
              {showAllLogs ? 'Show less' : `Show all ${measurements.length} entries`}
            </Text>
            {showAllLogs ? (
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

// ==========================================
// STYLES
// ==========================================

