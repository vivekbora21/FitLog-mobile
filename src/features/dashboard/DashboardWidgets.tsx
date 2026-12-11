import React, { useEffect, useRef } from 'react';
import { View, Text, ScrollView } from 'react-native';
import Animated, {
  FadeInDown,
  FadeInRight,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Flame, Trophy } from 'lucide-react-native';
import { PressableScale } from '../../components/ui';
import { haptics } from '../../lib/haptics';
import { useTheme } from '../../theme';
import type { DashboardStats } from '../../types';
import { useDashboardStyles } from './dashboard.styles';

export function StreakBadge({ streakDays }: { streakDays: number }) {
  const { colors } = useTheme();
  const styles = useDashboardStyles();
  const scale = useSharedValue(0.8);
  const prevStreak = useRef(streakDays);

  useEffect(() => {
    scale.set(
      withSequence(
        withSpring(1.15, { damping: 8, stiffness: 280 }),
        withSpring(1, { damping: 12, stiffness: 220 })
      )
    );
  }, [scale]);

  useEffect(() => {
    if (streakDays > prevStreak.current) {
      haptics.success();
      scale.set(withSequence(withTiming(1.3, { duration: 140 }), withSpring(1, { damping: 10 })));
    }
    prevStreak.current = streakDays;
  }, [streakDays, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      entering={ZoomIn.duration(420).springify().damping(12)}
      style={[styles.streakBadge, animatedStyle]}
      accessible
      accessibilityLabel={`${streakDays} day streak`}
    >
      <Flame size={18} color={colors.warning} fill={colors.warning} />
      <Text style={styles.streakValue}>{streakDays}</Text>
    </Animated.View>
  );
}

export function QuickAction({
  icon,
  label,
  onPress,
}: {
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
}) {
  const styles = useDashboardStyles();
  return (
    <PressableScale onPress={onPress} style={styles.quickAction} accessibilityLabel={label}>
      <View style={styles.quickIcon}>{icon}</View>
      <Text style={styles.quickLabel}>{label}</Text>
    </PressableScale>
  );
}

export function RecentPrsStrip({
  prs,
  onOpenProgress,
}: {
  prs: DashboardStats['recent_prs'];
  onOpenProgress: () => void;
}) {
  const { colors } = useTheme();
  const styles = useDashboardStyles();

  if (!prs.length) return null;

  return (
    <Animated.View entering={FadeInDown.delay(430).duration(450)}>
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitleInline}>Recent PRs</Text>
        <PressableScale haptic="selection" onPress={onOpenProgress}>
          <Text style={styles.sectionAction}>All records →</Text>
        </PressableScale>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.prScroll}
        style={styles.prScrollOuter}
        snapToInterval={172}
        decelerationRate="fast"
      >
        {prs.slice(0, 8).map((pr, idx) => (
          <Animated.View
            key={`${pr.exercise}-${idx}`}
            entering={FadeInRight.delay(100 + idx * 70).duration(380).springify().damping(12)}
            style={styles.prCard}
          >
            <View style={styles.prIcon}>
              <Trophy size={16} color={colors.warning} />
            </View>
            <Text style={styles.prExercise} numberOfLines={2}>
              {pr.exercise}
            </Text>
            <Text style={styles.prWeight}>
              {pr.max_weight_kg}
              <Text style={styles.prUnit}> kg × {pr.reps}</Text>
            </Text>
            <Text style={styles.prSub}>e1RM {Math.round(pr.estimated_1rm)} kg</Text>
          </Animated.View>
        ))}
      </ScrollView>
    </Animated.View>
  );
}
