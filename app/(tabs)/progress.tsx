import React, { useMemo, useState } from 'react';
import { Text, ScrollView, RefreshControl, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Scale, Trophy, Ruler, Plus, Utensils, Camera, Flame, Award } from 'lucide-react-native';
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
import { WeightSection } from '../../src/components/progress/WeightSection';
import { PrsSection } from '../../src/components/progress/PrsSection';
import { MeasurementsSection } from '../../src/components/progress/MeasurementsSection';
import { PressableScale, ScreenHeader } from '../../src/components/ui';
import { useTabBarClearance } from '../../src/components/navigation/TabBar';
import { useTheme } from '../../src/theme';
import { useStyles } from '../../src/components/progress/progress.styles';
import { parseNumberInput, toDateKey } from '../../src/lib/format';
import { haptics } from '../../src/lib/haptics';
import { useAuth } from '../../src/providers/auth';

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
