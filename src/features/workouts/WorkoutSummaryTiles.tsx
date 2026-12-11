import React from 'react';
import { View, Text } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { CheckCircle2, Clock, Layers, Minus, TrendingDown, TrendingUp } from 'lucide-react-native';
import { formatVolume } from '../../lib/format';
import { useTheme } from '../../theme';
import { useWorkoutsStyles } from './workouts.styles';

function SummaryTile({
  icon,
  value,
  label,
  tint,
  delta,
  deltaUnit,
  deltaFormatted,
}: {
  icon: React.ReactNode;
  value: string;
  label: string;
  tint: string;
  delta?: number | null;
  deltaUnit?: string;
  deltaFormatted?: string | null;
}) {
  const { colors } = useTheme();
  const styles = useWorkoutsStyles();

  const formatted =
    deltaFormatted !== undefined
      ? deltaFormatted
      : delta != null && delta !== 0
        ? `${delta > 0 ? '+' : ''}${delta}${deltaUnit ? deltaUnit : ''}`
        : null;

  return (
    <View style={styles.summaryTile} accessible accessibilityLabel={`${label}: ${value}`}>
      <View style={styles.summaryTopRow}>
        <View style={[styles.summaryIcon, { backgroundColor: tint }]}>{icon}</View>
        {formatted ? (
          <View style={styles.deltaBadge}>
            {delta != null && delta > 0 ? (
              <TrendingUp size={10} color={colors.success} strokeWidth={2.6} />
            ) : delta != null && delta < 0 ? (
              <TrendingDown size={10} color={colors.warning} strokeWidth={2.6} />
            ) : (
              <Minus size={10} color={colors.textMuted} strokeWidth={2} />
            )}
            <Text
              style={[
                styles.deltaText,
                delta != null && delta > 0 && { color: colors.success },
                delta != null && delta < 0 && { color: colors.warning },
              ]}
              numberOfLines={1}
            >
              {formatted}
            </Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

interface WorkoutSummaryTilesProps {
  count: number;
  countDelta: number;
  volume: number;
  volumeDelta: number;
  minutes: number;
  minutesDelta: number;
}

export function WorkoutSummaryTiles({
  count,
  countDelta,
  volume,
  volumeDelta,
  minutes,
  minutesDelta,
}: WorkoutSummaryTilesProps) {
  const { colors } = useTheme();
  const styles = useWorkoutsStyles();

  return (
    <>
      <Animated.View entering={FadeInDown.delay(60).duration(420)} style={styles.summaryRow}>
        <SummaryTile
          icon={<CheckCircle2 size={16} color={colors.primaryLight} />}
          value={String(count)}
          label="Sessions"
          tint={colors.tealTint}
          delta={countDelta}
        />
        <View style={styles.summaryDivider} />
        <SummaryTile
          icon={<Layers size={16} color={colors.cyan} />}
          value={formatVolume(volume)}
          label="Volume"
          tint={colors.cyanGlow}
          delta={volumeDelta}
          deltaFormatted={
            volumeDelta !== 0
              ? `${volumeDelta > 0 ? '+' : ''}${formatVolume(volumeDelta)}`
              : null
          }
        />
        <View style={styles.summaryDivider} />
        <SummaryTile
          icon={<Clock size={16} color={colors.amber} />}
          value={minutes ? `${minutes}m` : '0m'}
          label="Time"
          tint={colors.amberGlow}
          delta={minutesDelta}
          deltaUnit="m"
        />
      </Animated.View>
      <Text style={styles.summaryCaption}>Last 7 days · compared with the week before</Text>
    </>
  );
}
