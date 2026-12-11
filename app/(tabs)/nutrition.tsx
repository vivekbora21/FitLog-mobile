import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Animated, { FadeInDown } from 'react-native-reanimated';
import {
  Utensils,
  Plus,
  Copy,
  History,
  ChevronDown,
  Flame,
  Dumbbell,
  ShieldCheck,
  TrendingUp,
  Zap,
  Settings2,
} from 'lucide-react-native';
import { useAuth } from '../../src/providers/auth';
import { api, extractErrorMessage } from '../../src/api/client';
import { WeeklyNutritionProgress } from '../../src/components/nutrition/WeeklyNutritionProgress';
import { NutritionHeroCard } from '../../src/components/nutrition/NutritionHeroCard';
import { MealGroupCard } from '../../src/components/nutrition/MealGroupCard';
import { NutritionHistoryCard } from '../../src/components/nutrition/NutritionHistoryCard';
import { HydrationCard } from '../../src/components/nutrition/HydrationCard';
import { useNutritionStyles } from '../../src/components/nutrition/nutrition.styles';
import { computeWeeklyNutritionSummaries } from '../../src/lib/nutritionWeeks';
import {
  Badge,
  Button,
  DateNavigator,
  EmptyState,
  ErrorState,
  PressableScale,
  ProgressRing,
  ScreenHeader,
  ScreenSkeleton,
  useToast,
} from '../../src/components/ui';
import { useTabBarClearance } from '../../src/components/navigation/TabBar';
import { radius, spacing, useTheme } from '../../src/theme';
import { formatNumber, calculateMacroPercentage } from '../../src/types';
import type { MealEntry, NutritionDayResponse } from '../../src/types';
import { formatDayLabel, isValidDateKey, shiftDateKey, toDateKey } from '../../src/lib/format';
import { invalidateTrackingData } from '../../src/lib/queries';
import { haptics } from '../../src/lib/haptics';

const MEAL_ORDER: MealEntry['meal_type'][] = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];
const CUP_ML = 250;

const enter = (i: number) => FadeInDown.delay(60 + i * 70).duration(420);

const NUTRITION_TABS = [
  { key: 'DAILY' as const, label: 'Daily Fuel', icon: Utensils },
  { key: 'WEEKLY' as const, label: 'Weekly Nutrients', icon: TrendingUp },
];

export default function NutritionScreen() {
  const { colors } = useTheme();
  const styles = useNutritionStyles();
  const { user } = useAuth();
  const bottomClearance = useTabBarClearance();
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const params = useLocalSearchParams<{ date?: string }>();
  const [date, setDate] = useState(() => (isValidDateKey(params.date) ? params.date : toDateKey(new Date())));

  useEffect(() => {
    if (!isValidDateKey(params.date)) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) setDate(params.date!);
    });
    return () => {
      active = false;
    };
  }, [params.date]);

  const [historyDaysCount, setHistoryDaysCount] = useState(5);
  const [viewMode, setViewMode] = useState<'DAILY' | 'WEEKLY'>('DAILY');
  const scrollViewRef = useRef<ScrollView>(null);

  const queryKey = ['nutritionDay', date];
  const {
    data: nutritionData,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
    isPlaceholderData,
  } = useQuery({
    queryKey,
    queryFn: () => api.getNutrition(date),
    placeholderData: (prev) => prev,
  });

  const { data: historyData, refetch: refetchHistory } = useQuery({
    queryKey: ['nutritionHistory', Math.max(30, historyDaysCount)],
    queryFn: () => api.getNutritionHistory(Math.max(30, historyDaysCount)),
    placeholderData: (prev) => prev,
  });

  const waterMutation = useMutation({
    mutationFn: (ml: number) => api.updateWater(date, ml),
    onMutate: async (ml) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<NutritionDayResponse>(queryKey);
      if (previous) {
        queryClient.setQueryData<NutritionDayResponse>(queryKey, {
          ...previous,
          day: { ...previous.day, water_consumed_ml: ml },
        });
      }
      return { previous };
    },
    onError: (err, _ml, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(queryKey, ctx.previous);
      haptics.error();
      Alert.alert("Couldn't update water", extractErrorMessage(err));
    },
    onSettled: () => invalidateTrackingData(queryClient),
  });

  const deleteMutation = useMutation({
    mutationFn: (meal: MealEntry) => api.deleteMeal(meal.id),
    onMutate: async (meal) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<NutritionDayResponse>(queryKey);
      if (previous?.day) {
        queryClient.setQueryData<NutritionDayResponse>(queryKey, {
          ...previous,
          day: { ...previous.day, meals: previous.day.meals.filter((m) => m.id !== meal.id) },
        });
      }
      return { previous };
    },
    onSuccess: (_res, meal) => {
      haptics.success();
      toast({ message: `Deleted ${meal.name}`, actionLabel: 'Undo', onAction: () => restoreMutation.mutate(meal) });
    },
    onError: (err, _meal, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(queryKey, ctx.previous);
      haptics.error();
      Alert.alert("Couldn't delete entry", extractErrorMessage(err));
    },
    onSettled: () => invalidateTrackingData(queryClient),
  });

  const restoreMutation = useMutation({
    mutationFn: (meal: MealEntry) =>
      api.addMeal({
        date,
        meal_type: meal.meal_type,
        name: meal.name,
        ...(meal.food
          ? { food: meal.food, servings: meal.servings ?? 1 }
          : { calories: meal.calories, protein_g: meal.protein_g, carbs_g: meal.carbs_g, fat_g: meal.fat_g }),
      }),
    onError: (err) => Alert.alert("Couldn't restore entry", extractErrorMessage(err)),
    onSettled: () => invalidateTrackingData(queryClient),
  });

  const repeatMutation = useMutation({
    mutationFn: () => api.repeatYesterday(date),
    onSuccess: (res) => {
      haptics.success();
      Alert.alert('Meals copied', `${res.copied_count} entries copied from the previous day.`);
    },
    onError: (err) => {
      haptics.error();
      Alert.alert("Couldn't copy meals", extractErrorMessage(err));
    },
    onSettled: () => invalidateTrackingData(queryClient),
  });

  const onRefresh = async () => {
    haptics.light();
    await Promise.all([refetch(), refetchHistory()]);
  };

  const openAddMeal = (mealType?: MealEntry['meal_type'], targetDate?: string, mode?: string) =>
    router.push({
      pathname: '/meal/add',
      params: {
        date: targetDate || date,
        ...(mealType ? { type: mealType } : {}),
        ...(mode ? { mode } : {}),
      },
    });

  const openMeal = (meal: MealEntry) => router.push({ pathname: '/meal/[id]', params: { id: meal.id, date } });

  const day = nutritionData?.day;
  const targets = nutritionData?.targets;
  const previousDayMeals = nutritionData?.yesterday_meals ?? [];
  const todayKey = toDateKey(new Date());
  const historyDays = useMemo(() => historyData?.history ?? [], [historyData?.history]);

  const plan = nutritionData?.plan;
  const planMode =
    plan?.mode ||
    (historyData?.program?.mode as any) ||
    (user?.profile?.fitness_goal === 'FAT_LOSS'
      ? 'CUT'
      : user?.profile?.fitness_goal === 'HYPERTROPHY' || user?.profile?.fitness_goal === 'STRENGTH'
        ? 'BULK'
        : 'CUT');
  const targetType: 'MAX' | 'MIN' | 'TARGET' =
    plan?.target_type || (planMode === 'BULK' ? 'MIN' : planMode === 'CUT' ? 'MAX' : 'TARGET');
  const isBulk = targetType === 'MIN' || planMode === 'BULK';
  const isCut = targetType === 'MAX' || planMode === 'CUT';

  const weeklySummaries = useMemo(
    () => computeWeeklyNutritionSummaries(historyDays, targets, planMode),
    [historyDays, targets, planMode]
  );
  const thisWeek = weeklySummaries[0];
  const displayedHistoryDays = useMemo(
    () => historyDays.slice(0, historyDaysCount),
    [historyDays, historyDaysCount]
  );

  const mealGroups = useMemo(() => {
    const meals = day?.meals || [];
    return MEAL_ORDER.map((type) => {
      const items = meals.filter((m) => m.meal_type === type);
      return { type, items, calories: items.reduce((sum, m) => sum + (m.calories || 0), 0) };
    }).filter((g) => g.items.length > 0);
  }, [day?.meals]);

  const isToday = formatDayLabel(date) === 'Today';
  const metMacrosRef = useRef<Record<string, boolean>>({});
  useEffect(() => {
    if (!isToday) {
      metMacrosRef.current = {};
      return;
    }
    const macroValues = [
      { label: 'Protein', consumed: day?.total_protein || 0, target: targets?.protein_g || 160 },
      { label: 'Carbs', consumed: day?.total_carbs || 0, target: targets?.carbs_g || 240 },
      { label: 'Fat', consumed: day?.total_fat || 0, target: targets?.fat_g || 65 },
    ];
    let justMet = false;
    macroValues.forEach((m) => {
      const met = m.target > 0 && m.consumed >= m.target;
      if (met && !metMacrosRef.current[m.label]) justMet = true;
      metMacrosRef.current[m.label] = met;
    });
    if (justMet) haptics.success();
  }, [isToday, day?.total_protein, day?.total_carbs, day?.total_fat, targets?.protein_g, targets?.carbs_g, targets?.fat_g]);

  if (isLoading && !nutritionData) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScreenSkeleton />
      </SafeAreaView>
    );
  }

  if (isError && !nutritionData) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ErrorState
          title="Couldn't load nutrition"
          message={extractErrorMessage(error)}
          onRetry={onRefresh}
          retrying={isRefetching}
        />
      </SafeAreaView>
    );
  }

  const caloriesConsumed = day?.total_calories || 0;
  const exerciseCalories = targets?.exercise_calories || 0;
  const caloriesTarget = (targets?.daily_calories || 2200) + exerciseCalories;
  const calPct = calculateMacroPercentage(caloriesConsumed, caloriesTarget);
  const caloriesLeft = caloriesTarget - caloriesConsumed;

  let ringPct = Math.min(100, Math.max(0, calPct));
  let ringColor = colors.heroEmerald;
  let ringGradient = colors.heroCyan;
  let ringValue = formatNumber(Math.abs(caloriesLeft));
  let ringLabel = caloriesLeft >= 0 ? 'kcal remaining' : 'kcal over';
  let ringValueColor: string | undefined;
  let statStatusValue = `${calPct}%`;
  let statAccent = true;

  if (isBulk) {
    if (caloriesConsumed < caloriesTarget) {
      ringValue = formatNumber(caloriesTarget - caloriesConsumed);
      ringColor = colors.heroAmber;
      ringGradient = colors.heroEmerald;
      ringLabel = 'kcal needed (min)';
      statStatusValue = `${calPct}% of min`;
      statAccent = false;
    } else {
      const surplus = caloriesConsumed - caloriesTarget;
      ringPct = 100;
      ringColor = colors.heroEmerald;
      ringGradient = colors.heroCyan;
      ringValue = surplus > 0 ? `+${formatNumber(surplus)}` : 'Hit!';
      ringValueColor = colors.heroEmerald;
      ringLabel = 'kcal surplus · Min met 🎉';
      statStatusValue = 'Min Met';
      statAccent = true;
    }
  } else if (isCut) {
    if (caloriesConsumed <= caloriesTarget) {
      ringLabel = 'kcal left (max)';
      statStatusValue = `${calPct}% (Under)`;
    } else {
      ringPct = 100;
      ringColor = colors.heroAmber;
      ringGradient = colors.heroDanger;
      ringValue = formatNumber(caloriesConsumed - caloriesTarget);
      ringValueColor = colors.heroAmber;
      ringLabel = 'kcal over deficit max';
      statStatusValue = 'Over Max';
      statAccent = false;
    }
  }

  const macros = [
    {
      label: 'Protein',
      sublabel: isCut ? 'Shield (2.1g/kg)' : isBulk ? 'Growth (1.8g/kg)' : undefined,
      consumed: day?.total_protein || 0,
      target: targets?.protein_g || 160,
      color: colors.protein,
    },
    { label: 'Carbs', consumed: day?.total_carbs || 0, target: targets?.carbs_g || 240, color: colors.carbs },
    { label: 'Fat', consumed: day?.total_fat || 0, target: targets?.fat_g || 65, color: colors.fat },
  ];

  const waterMl = day?.water_consumed_ml || 0;
  const waterTargetMl = targets?.water_ml || 2500;
  const dayLabel = formatDayLabel(date);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomClearance }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={onRefresh}
            tintColor={colors.primaryLight}
            colors={[colors.primaryLight]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
        <ScreenHeader
          eyebrow="Fuel"
          title="Nutrition"
          right={
            <PressableScale
              onPress={() => openAddMeal()}
              style={styles.headerAddBtn}
              accessibilityLabel="Log food"
            >
              <Plus size={20} color="#FFFFFF" strokeWidth={2.6} />
            </PressableScale>
          }
        />

        <Animated.View entering={enter(0)} style={styles.tabsRow}>
          {NUTRITION_TABS.map((tab) => {
            const active = tab.key === viewMode;
            const Icon = tab.icon;
            return (
              <PressableScale
                key={tab.key}
                onPress={() => {
                  haptics.selection();
                  setViewMode(tab.key);
                }}
                style={[styles.tabItem, active && styles.tabItemActive]}
                accessibilityLabel={tab.key === 'DAILY' ? 'Daily Fuel log' : 'Weekly Nutrients and progress'}
              >
                <Icon size={16} color={active ? colors.primaryLight : colors.textMuted} strokeWidth={active ? 2.4 : 1.8} />
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{tab.label}</Text>
                {tab.key === 'WEEKLY' && thisWeek && thisWeek.logged_count > 0 && (
                  <View style={[styles.tabBadge, active && styles.tabBadgeActive]}>
                    <Text style={[styles.tabBadgeText, active && styles.tabBadgeTextActive]}>
                      {thisWeek.logged_count}/7d
                    </Text>
                  </View>
                )}
              </PressableScale>
            );
          })}
        </Animated.View>

        {viewMode === 'WEEKLY' ? (
          <WeeklyNutritionProgress
            history={historyDays}
            targets={targets}
            planMode={planMode}
            targetType={targetType}
            selectedDate={date}
            onSelectDate={(newDate) => {
              setDate(newDate);
              setViewMode('DAILY');
              scrollViewRef.current?.scrollTo({ y: 0, animated: true });
            }}
            onLogMealForDate={(targetDate) => {
              openAddMeal(undefined, targetDate);
            }}
          />
        ) : (
          <>
            <DateNavigator date={date} onChange={setDate} />

            <Animated.View entering={enter(0)}>
              <View style={styles.planBannerRow}>
                <View
                  style={[
                    styles.planBannerIcon,
                    { backgroundColor: isBulk ? `${colors.amber}20` : isCut ? `${colors.primaryLight}20` : `${colors.cyan}20` },
                  ]}
                >
                  {isBulk ? (
                    <Dumbbell size={14} color={colors.amber} />
                  ) : isCut ? (
                    <Flame size={14} color={colors.primaryLight} />
                  ) : (
                    <ShieldCheck size={14} color={colors.cyan} />
                  )}
                </View>
                <View style={styles.planBannerInfo}>
                  <View style={styles.planBannerTitleRow}>
                    <Text style={styles.planBannerTitle}>
                      {isBulk ? 'Bulk Plan · Surplus Floor' : isCut ? 'Cut Plan · Deficit Ceiling' : 'Maintenance Plan'}
                    </Text>
                    <Badge
                      label={isBulk ? 'Min Target' : isCut ? 'Deficit Max' : 'Target'}
                      tone={isBulk ? 'amber' : isCut ? 'cyan' : 'slate'}
                    />
                  </View>
                  <Text style={styles.planBannerDesc} numberOfLines={2}>
                    {isBulk
                      ? `Eat at least ${formatNumber(caloriesTarget)} kcal with ${targets?.protein_g || 160}g protein to maximize muscle growth.`
                      : isCut
                        ? `Stay under ${formatNumber(caloriesTarget)} kcal while hitting ${targets?.protein_g || 160}g protein to protect lean muscle.`
                        : `Aim for ${formatNumber(caloriesTarget)} kcal and ${targets?.protein_g || 160}g protein daily.`}
                  </Text>
                </View>
                <PressableScale
                  haptic="selection"
                  onPress={() => router.push('/nutrition-targets')}
                  style={styles.editTargetsBtn}
                  accessibilityLabel="Edit nutrition targets"
                >
                  <Settings2 size={16} color={colors.primaryLight} />
                </PressableScale>
              </View>
            </Animated.View>

            <Animated.View entering={enter(1)}>
              <NutritionHeroCard
                headerTitle={isCut ? 'Daily Deficit Track' : isBulk ? 'Daily Muscle Surplus' : 'Daily Energy Balance'}
                headerSubtitle={planMode ? `${planMode} TARGET` : 'CALORIE GOAL'}
                headerIcon={
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: radius.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isBulk ? `${colors.heroAmber}26` : isCut ? `${colors.heroEmerald}26` : `${colors.heroCyan}26`,
                    }}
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
                headerBadgeLabel={isBulk ? 'Surplus Target' : isCut ? 'Deficit Max' : 'Daily Goal'}
                headerBadgeTone={isBulk ? 'amber' : isCut ? 'emerald' : 'cyan'}
                percentage={ringPct}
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
                primaryValue={ringValue}
                primaryValueColor={ringValueColor}
                primaryLabel={ringLabel}
                statusBadgeText={statStatusValue}
                statusBadgeTone={
                  isCut
                    ? caloriesLeft < 0
                      ? 'rose'
                      : 'emerald'
                    : isBulk
                      ? caloriesConsumed >= caloriesTarget
                        ? 'emerald'
                        : 'amber'
                      : caloriesLeft < 0
                        ? 'rose'
                        : 'cyan'
                }
                stats={[
                  {
                    label: 'Eaten',
                    value: formatNumber(caloriesConsumed),
                    unit: 'kcal',
                    icon: <Utensils size={11} color={colors.heroEmerald} />,
                  },
                  {
                    label: isBulk ? 'Min Target' : isCut ? 'Max Deficit' : 'Goal',
                    value: formatNumber(caloriesTarget),
                    unit: 'kcal',
                    icon: <ShieldCheck size={11} color={colors.heroCyan} />,
                    badgeText: exerciseCalories > 0 ? `+${formatNumber(exerciseCalories)} earned` : undefined,
                    badgeTone: exerciseCalories > 0 ? 'rose' : undefined,
                  },
                  {
                    label: isBulk ? (caloriesConsumed >= caloriesTarget ? 'Surplus' : 'Remaining') : isCut ? 'Deficit' : 'Balance',
                    value: statStatusValue,
                    highlight: true,
                    accentColor: statAccent ? (isCut && caloriesLeft < 0 ? colors.heroDanger : colors.heroEmerald) : undefined,
                    badgeTone: isCut
                      ? caloriesLeft < 0
                        ? 'rose'
                        : 'emerald'
                      : isBulk
                        ? caloriesConsumed >= caloriesTarget
                          ? 'emerald'
                          : 'amber'
                        : 'cyan',
                    badgeText: isCut
                      ? caloriesLeft >= 0
                        ? 'On Track'
                        : 'Over Limit'
                      : isBulk
                        ? caloriesConsumed >= caloriesTarget
                          ? 'Surplus Met'
                          : 'In Progress'
                        : 'Tracking',
                    icon: (
                      <TrendingUp
                        size={11}
                        color={statAccent ? (isCut && caloriesLeft < 0 ? colors.heroDanger : colors.heroEmerald) : colors.heroTextSecondary}
                      />
                    ),
                  },
                ]}
              />
            </Animated.View>

            <Animated.View entering={enter(2)} style={styles.macroRow}>
              {macros.map((m, i) => {
                const pct = calculateMacroPercentage(m.consumed, m.target);
                return (
                  <View
                    key={m.label}
                    style={[styles.macroTile, { borderColor: `${m.color}40` }]}
                    accessible
                    accessibilityLabel={`${m.label}: ${formatNumber(m.consumed)} of ${formatNumber(m.target)} grams`}
                  >
                    <ProgressRing percentage={pct} size={68} strokeWidth={7} color={m.color} delay={350 + i * 100}>
                      <Text style={[styles.macroPct, { color: m.color }]}>{pct}%</Text>
                    </ProgressRing>
                    <Text style={styles.macroLabel}>{m.label}</Text>
                    {m.sublabel ? (
                      <Text style={[styles.macroSublabel, { color: m.color }]}>{m.sublabel}</Text>
                    ) : null}
                    <Text style={styles.macroValue}>
                      {formatNumber(m.consumed)}
                      <Text style={styles.macroTarget}> / {formatNumber(m.target)}g</Text>
                    </Text>
                  </View>
                );
              })}
            </Animated.View>

            <HydrationCard
              waterMl={waterMl}
              waterTargetMl={waterTargetMl}
              cupMl={CUP_ML}
              disabled={isPlaceholderData}
              onUpdateWater={(ml) => waterMutation.mutate(ml)}
            />

            <Animated.View entering={enter(3)}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>{isToday ? "Today's meals" : `Meals · ${dayLabel}`}</Text>
                <View style={styles.sectionHeaderRight}>
                  {mealGroups.length > 0 && (
                    <Text style={styles.sectionMeta}>{day?.meals?.length ?? 0} entries</Text>
                  )}
                  <PressableScale
                    haptic="selection"
                    onPress={() => openAddMeal(undefined, date, 'quick')}
                    style={styles.headerQuickAddChip}
                    accessibilityLabel="Quick add food or calories"
                  >
                    <Zap size={12} color={colors.amber} />
                    <Text style={styles.headerQuickAddText}>Quick Add</Text>
                  </PressableScale>
                </View>
              </View>
            </Animated.View>

            {mealGroups.length > 0 ? (
              mealGroups.map((group, gi) => (
                <MealGroupCard
                  key={group.type}
                  type={group.type}
                  items={group.items}
                  calories={group.calories}
                  index={gi}
                  disabled={isPlaceholderData}
                  onQuickAdd={() => openAddMeal(group.type, date, 'quick')}
                  onAdd={() => openAddMeal(group.type)}
                  onOpenMeal={openMeal}
                  onDeleteMeal={(meal) => deleteMutation.mutate(meal)}
                />
              ))
            ) : (
              <EmptyState
                title={isToday ? 'No meals logged yet' : `Nothing logged for ${dayLabel}`}
                description="Log your meals to track calories and macros against your daily targets."
                icon={<Utensils size={24} color={colors.primaryLight} />}
                action={
                  <View style={styles.emptyActions}>
                    <Button
                      title="Log food"
                      size="sm"
                      icon={<Plus size={16} color="#FFFFFF" />}
                      iconPosition="left"
                      onPress={() => openAddMeal()}
                    />
                    {previousDayMeals.length > 0 && (
                      <Button
                        title={`Copy previous day (${previousDayMeals.length})`}
                        size="sm"
                        variant="secondary"
                        loading={repeatMutation.isPending}
                        icon={<Copy size={16} color={colors.textPrimary} />}
                        iconPosition="left"
                        onPress={() => repeatMutation.mutate()}
                      />
                    )}
                  </View>
                }
              />
            )}

            {mealGroups.length > 0 && (
              <Button
                title="Log food"
                variant="outline"
                icon={<Plus size={18} color={colors.primaryLight} />}
                iconPosition="left"
                onPress={() => openAddMeal()}
                style={styles.addMoreBtn}
              />
            )}

            <Animated.View entering={enter(4)}>
              <View style={styles.historySectionHeader}>
                <View style={{ flex: 1 }}>
                  <View style={styles.historyTitleRow}>
                    <History size={18} color={colors.primaryLight} />
                    <Text style={styles.sectionTitle}>Daily Nutrition History</Text>
                  </View>
                  <Text style={styles.historySubhead}>
                    Last {historyDaysCount} days · {formatDayLabel(shiftDateKey(todayKey, -(historyDaysCount - 1)))} to Today
                  </Text>
                </View>
              </View>
            </Animated.View>

            {displayedHistoryDays.map((item, i) => (
              <Animated.View key={item.date} entering={enter(5 + Math.min(i, 5))}>
                <NutritionHistoryCard
                  item={item}
                  isSelected={item.date === date}
                  activePlanMode={planMode}
                  activeTargetType={targetType}
                  onSelect={() => {
                    haptics.selection();
                    setDate(item.date);
                    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
                  }}
                  onLogMeal={() => openAddMeal(undefined, item.date)}
                />
              </Animated.View>
            ))}

            <Animated.View entering={enter(5)} style={styles.historyActionsRow}>
              <Button
                title="View more history (+10 days)"
                variant="secondary"
                icon={<ChevronDown size={16} color={colors.textPrimary} />}
                iconPosition="right"
                onPress={() => {
                  haptics.selection();
                  setHistoryDaysCount((c) => c + 10);
                }}
                style={{ flex: 1 }}
              />
              {historyDaysCount > 5 && (
                <Button
                  title="Show 5 days"
                  variant="ghost"
                  onPress={() => {
                    haptics.selection();
                    setHistoryDaysCount(5);
                  }}
                  style={{ marginLeft: spacing.xs }}
                />
              )}
            </Animated.View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
