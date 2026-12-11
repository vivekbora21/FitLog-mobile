import React from 'react';
import { View, Text } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { ChevronRight, Dumbbell, Flame } from 'lucide-react-native';
import { ArcGauge, Card, ProgressBar } from '../../components/ui';
import { calculateMacroPercentage, formatNumber } from '../../types';
import { useTheme } from '../../theme';
import { useDashboardStyles } from './dashboard.styles';

interface FuelMacrosCardProps {
  calConsumed: number;
  calTarget: number;
  calPct: number;
  calDiff: number;
  calRemaining: number;
  isBulk: boolean;
  isCut: boolean;
  macros: { label: string; consumed: number; target: number; color: string }[];
  onPress: () => void;
}

export function FuelMacrosCard({
  calConsumed,
  calTarget,
  calPct,
  calDiff,
  calRemaining,
  isBulk,
  isCut,
  macros,
  onPress,
}: FuelMacrosCardProps) {
  const { colors } = useTheme();
  const styles = useDashboardStyles();

  return (
    <Animated.View entering={FadeInDown.delay(290).duration(450)}>
      <Card elevated onPress={onPress} accessibilityHint="Opens nutrition details" style={styles.heroCard}>
        <View style={styles.fuelHeaderRow}>
          <Text style={styles.fuelTitle}>Fuel &amp; Macros</Text>
          <Text style={styles.fuelEatenPill}>
            {formatNumber(calConsumed)} / {formatNumber(calTarget)} kcal
          </Text>
        </View>
        <View style={styles.heroRow}>
          <ArcGauge
            percentage={isBulk && calConsumed >= calTarget ? 100 : Math.min(100, Math.max(0, calPct))}
            size={128}
            strokeWidth={11}
            arcAngle={220}
            color={
              isBulk
                ? calConsumed >= calTarget
                  ? colors.success
                  : colors.amber
                : isCut && calDiff > 0
                  ? colors.warning
                  : colors.primaryLight
            }
            gradientTo={
              isBulk
                ? calConsumed >= calTarget
                  ? colors.cyan
                  : colors.primaryLight
                : isCut && calDiff > 0
                  ? colors.rose
                  : colors.cyan
            }
            delay={250}
          >
            <View style={styles.dashboardArcCenter}>
              <View
                style={[
                  styles.dashboardArcIconWrap,
                  {
                    backgroundColor: isBulk
                      ? `${colors.amber}18`
                      : isCut && calDiff > 0
                        ? `${colors.rose}18`
                        : `${colors.primaryLight}18`,
                  },
                ]}
              >
                {isBulk ? (
                  <Dumbbell size={11} color={calConsumed >= calTarget ? colors.success : colors.amber} />
                ) : (
                  <Flame size={11} color={isCut && calDiff > 0 ? colors.rose : colors.primaryLight} />
                )}
              </View>
              <Text
                style={[
                  styles.ringValue,
                  isBulk && calConsumed >= calTarget && { color: colors.success },
                  isCut && calDiff > 0 && { color: colors.warning },
                ]}
              >
                {isBulk
                  ? calConsumed >= calTarget
                    ? calDiff > 0
                      ? `+${formatNumber(calDiff)}`
                      : 'Hit!'
                    : formatNumber(Math.max(0, calRemaining))
                  : formatNumber(Math.abs(calRemaining))}
              </Text>
              <Text
                style={[
                  styles.ringLabel,
                  isBulk && calConsumed >= calTarget && { color: colors.success },
                  isCut && calDiff > 0 && { color: colors.warning },
                ]}
              >
                {isBulk
                  ? calConsumed >= calTarget
                    ? 'surplus met!'
                    : 'kcal needed'
                  : calRemaining >= 0
                    ? 'kcal left'
                    : 'kcal over'}
              </Text>
            </View>
          </ArcGauge>

          <View style={styles.macroCol}>
            {macros.map((m, i) => (
              <View key={m.label} style={styles.macroItem}>
                <View style={styles.macroTextRow}>
                  <Text style={styles.macroLabel}>{m.label}</Text>
                  <Text style={styles.macroValue}>
                    {formatNumber(m.consumed)}
                    <Text style={styles.macroTarget}>/{formatNumber(m.target)}g</Text>
                  </Text>
                </View>
                <ProgressBar
                  percentage={calculateMacroPercentage(m.consumed, m.target)}
                  color={m.color}
                  height={6}
                  delay={350 + i * 90}
                />
              </View>
            ))}
          </View>
        </View>
        <View style={styles.heroFooter}>
          <Text style={styles.heroFooterText}>
            {formatNumber(calConsumed)} of{' '}
            {isBulk
              ? `min ${formatNumber(calTarget)}`
              : isCut
                ? `max ${formatNumber(calTarget)}`
                : formatNumber(calTarget)}{' '}
            kcal eaten
          </Text>
          <ChevronRight size={16} color={colors.textMuted} />
        </View>
      </Card>
    </Animated.View>
  );
}
