import React, { useState } from 'react';
import { View, Text } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Check, GlassWater, Pencil, X } from 'lucide-react-native';
import { Card, Input, PressableScale, ProgressRing, Stepper, WaterCups } from '../ui';
import { useTheme } from '../../theme';
import { useNutritionStyles } from './nutrition.styles';

const WATER_PRESETS = [
  { amount: 250, label: 'Cup', highlight: false },
  { amount: 500, label: 'Shaker', highlight: true },
  { amount: 750, label: 'Bottle', highlight: false },
  { amount: 1000, label: 'Flask', highlight: false },
] as const;

interface HydrationCardProps {
  waterMl: number;
  waterTargetMl: number;
  cupMl: number;
  disabled: boolean;
  onUpdateWater: (nextMl: number) => void;
}

export function HydrationCard({
  waterMl,
  waterTargetMl,
  cupMl,
  disabled,
  onUpdateWater,
}: HydrationCardProps) {
  const { colors } = useTheme();
  const styles = useNutritionStyles();
  const [isEditingWater, setIsEditingWater] = useState(false);
  const [customWaterInput, setCustomWaterInput] = useState('');

  const waterTargetCups = Math.max(1, Math.round(waterTargetMl / cupMl));
  const waterCups = Math.round(waterMl / cupMl);

  return (
    <Animated.View entering={FadeInDown.delay(200).duration(420)}>
      <Card style={styles.waterCard}>
        <View style={styles.waterHeader}>
          <View style={styles.waterTitleRow}>
            <View style={styles.waterIcon}>
              <GlassWater size={16} color={colors.blue} />
            </View>
            <Text style={styles.waterTitle}>Hydration</Text>
          </View>
          <View style={styles.waterAmountRow}>
            <PressableScale
              haptic="selection"
              onPress={() => {
                setCustomWaterInput(String(waterMl));
                setIsEditingWater((prev) => !prev);
              }}
              style={styles.waterAmountBtn}
              accessibilityLabel="Tap to set exact water amount"
            >
              <Text style={styles.waterAmount}>
                {(waterMl / 1000).toFixed(2)}
                <Text style={styles.waterAmountTarget}> / {(waterTargetMl / 1000).toFixed(1)} L</Text>
              </Text>
              <Pencil size={12} color={colors.textMuted} />
            </PressableScale>
            <ProgressRing
              percentage={Math.min(100, Math.round((waterMl / Math.max(1, waterTargetMl)) * 100))}
              size={32}
              strokeWidth={3.5}
              color={colors.blue}
              gradientTo={colors.cyan}
            />
          </View>
        </View>

        {isEditingWater && (
          <Animated.View entering={FadeInDown.duration(160)} style={styles.waterCustomRow}>
            <Input
              label="Exact Water (ml)"
              keyboardType="number-pad"
              placeholder="e.g. 2000"
              value={customWaterInput}
              onChangeText={(t) => setCustomWaterInput(t.replace(/[^0-9]/g, ''))}
              containerStyle={styles.waterCustomInput}
              autoFocus
            />
            <PressableScale
              haptic="medium"
              onPress={() => {
                const parsed = parseInt(customWaterInput, 10);
                if (!isNaN(parsed) && parsed >= 0) {
                  onUpdateWater(parsed);
                }
                setIsEditingWater(false);
              }}
              style={styles.waterSaveBtn}
              accessibilityLabel="Save exact water amount"
            >
              <Check size={16} color="#FFFFFF" strokeWidth={3} />
            </PressableScale>
            <PressableScale
              haptic="selection"
              onPress={() => setIsEditingWater(false)}
              style={styles.waterCancelBtn}
              accessibilityLabel="Cancel editing water"
            >
              <X size={16} color={colors.textSecondary} />
            </PressableScale>
          </Animated.View>
        )}

        <View style={styles.waterPresetsRow}>
          {WATER_PRESETS.map((preset) => (
            <PressableScale
              key={preset.amount}
              haptic="selection"
              onPress={() => onUpdateWater(waterMl + preset.amount)}
              style={[styles.waterPresetChip, preset.highlight && styles.waterPresetHighlight]}
              accessibilityLabel={`Add ${preset.amount}ml ${preset.label.toLowerCase()}`}
            >
              <Text style={styles.waterPresetPlus}>+</Text>
              <Text
                style={[styles.waterPresetAmount, preset.highlight && { color: colors.blue }]}
              >
                {preset.amount}ml
              </Text>
              <Text style={styles.waterPresetLabel}>{preset.label}</Text>
            </PressableScale>
          ))}
        </View>

        <View style={styles.waterControls}>
          <Text style={styles.waterHint}>
            {waterCups} of {waterTargetCups} cups · {cupMl} ml each
          </Text>
          <Stepper
            label="a cup of water"
            accentColor={colors.blue}
            disabled={disabled}
            canDecrement={waterMl > 0}
            onDecrement={() => onUpdateWater(Math.max(0, waterMl - cupMl))}
            onIncrement={() => onUpdateWater(waterMl + cupMl)}
          />
        </View>
        <View style={styles.cupsRow}>
          <WaterCups
            cups={waterCups}
            targetCups={waterTargetCups}
            maxDisplay={12}
            accentColor={colors.blue}
          />
        </View>
      </Card>
    </Animated.View>
  );
}
