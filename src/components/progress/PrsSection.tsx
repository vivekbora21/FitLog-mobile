import React, { useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import {
  ChevronDown,
  ChevronUp,
  Plus,
  Search,
  Sparkles,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react-native';
import { api } from '../../api/client';
import { Badge, Button, Card, EmptyState, PeriodFilter, PressableScale } from '../ui';
import { HBarChart, LineChart, formatShortDate, type HBarDatum } from '../charts';
import { useTheme } from '../../theme';
import type { PersonalRecord } from '../../types';
import type { PrCelebrationData } from './PrCelebrationModal';
import { useStyles } from './progress.styles';
import {
  HISTORY_PAGE_SIZE,
  MUSCLE_FILTERS,
  WEIGHT_PERIOD_OPTIONS,
  enter,
  type TimeframeScope,
} from './weightMath';

export function PrsSection({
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
