import React from 'react';
import { View, Text } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Flag } from 'lucide-react-native';
import { ArcGauge, HeroBanner } from '../../components/ui';
import { useTheme } from '../../theme';
import { usePlanStyles } from './plan.styles';
import type { WorkoutPlan } from '../../types';

interface PlanHeroCardProps {
  program: NonNullable<WorkoutPlan['program']>;
  planState?: WorkoutPlan['plan_state'];
  duration: number;
  displayDay: number;
  completedWorkouts: number;
  completionPercent: number;
  remaining: number;
}

export function PlanHeroCard({
  program,
  planState,
  duration,
  displayDay,
  completedWorkouts,
  completionPercent,
  remaining,
}: PlanHeroCardProps) {
  const { colors } = useTheme();
  const styles = usePlanStyles();

  return (
    <Animated.View entering={FadeInDown.delay(60).duration(420)}>
      <HeroBanner waveOpacity={0.68} contentStyle={styles.heroInner}>
        <View style={styles.heroTopRow}>
          <View style={styles.heroTitleCol}>
            <View style={styles.heroPillBadge}>
              <Text style={styles.heroPillText}>
                {(program.mode_label || 'Workout plan') + ` · ${duration} days`}
              </Text>
            </View>
            <Text style={styles.heroTitle} numberOfLines={2}>
              {program.name}
            </Text>
            {program.start_weight_kg && program.target_weight_kg ? (
              <Text style={styles.heroGoalText}>
                Weight goal: {program.start_weight_kg} → {program.target_weight_kg} kg
              </Text>
            ) : null}
          </View>

          <ArcGauge
            percentage={Math.min(100, Math.max(0, completionPercent))}
            size={78}
            strokeWidth={7}
            arcAngle={260}
            color={colors.heroEmerald}
            gradientTo={colors.heroCyan}
            trackColor="rgba(255,255,255,0.14)"
          >
            <View style={styles.heroRingCenter}>
              <Text style={styles.heroRingPct}>{Math.round(completionPercent)}%</Text>
              <Text style={styles.heroRingLbl}>DONE</Text>
            </View>
          </ArcGauge>
        </View>

        <View style={styles.heroMetricsRow}>
          <View style={styles.heroMetricBox}>
            <Text style={styles.heroMetricVal}>
              Day {displayDay}/{duration}
            </Text>
            <Text style={styles.heroMetricLbl}>PROGRESS</Text>
          </View>
          <View style={styles.heroMetricBox}>
            <Text style={[styles.heroMetricVal, { color: colors.heroEmerald }]}>
              {completedWorkouts}
            </Text>
            <Text style={styles.heroMetricLbl}>COMPLETED</Text>
          </View>
          <View style={styles.heroMetricBox}>
            <Text style={[styles.heroMetricVal, { color: colors.heroCyan }]}>{remaining}d</Text>
            <Text style={styles.heroMetricLbl}>REMAINING</Text>
          </View>
        </View>

        <View style={styles.heroFooterRow}>
          <Text style={styles.heroFooterText}>
            Start {program.start_date} · Ends{' '}
            {planState?.effective_end_date || program.effective_end_date || '—'}
          </Text>
          <Text style={styles.heroFooterText}>
            {planState?.missed_workout_count ?? 0} missed
          </Text>
        </View>

        {planState?.near_completion ? (
          <View style={styles.heroAlertPill}>
            <Flag size={12} color={colors.heroAmber} />
            <Text style={styles.heroAlertText}>
              3 days left — finish your scheduled workouts.
            </Text>
          </View>
        ) : null}
      </HeroBanner>
    </Animated.View>
  );
}
