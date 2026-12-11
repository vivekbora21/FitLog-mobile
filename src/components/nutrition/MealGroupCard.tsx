import React from 'react';
import { View, Text } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { Coffee, Cookie, Moon, Plus, Sun, Trash2, Zap } from 'lucide-react-native';
import { Card, PressableScale, SwipeDeleteRow } from '../ui';
import { radius, useTheme } from '../../theme';
import { formatNumber } from '../../types';
import type { MealEntry } from '../../types';
import { useNutritionStyles } from './nutrition.styles';

const MEAL_META: Record<
  MealEntry['meal_type'],
  { label: string; icon: typeof Coffee; color: 'amber' | 'primaryLight' | 'violet' | 'cyan' }
> = {
  BREAKFAST: { label: 'Breakfast', icon: Coffee, color: 'amber' },
  LUNCH: { label: 'Lunch', icon: Sun, color: 'primaryLight' },
  DINNER: { label: 'Dinner', icon: Moon, color: 'violet' },
  SNACK: { label: 'Snacks', icon: Cookie, color: 'cyan' },
};

function MacroChip({ letter, value, color }: { letter: string; value: number; color: string }) {
  const styles = useNutritionStyles();
  return (
    <View style={styles.macroChip}>
      <View style={[styles.macroDot, { backgroundColor: color }]} />
      <Text style={styles.macroChipText}>
        {letter} {formatNumber(value)}g
      </Text>
    </View>
  );
}

function MealRow({
  meal,
  bordered,
  disabled,
  onOpen,
  onDelete,
}: {
  meal: MealEntry;
  bordered: boolean;
  disabled: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const { colors } = useTheme();
  const styles = useNutritionStyles();

  return (
    <SwipeDeleteRow disabled={disabled} onDelete={onDelete} borderRadius={radius.md}>
      <View style={[styles.mealRow, bordered && styles.mealRowBorder]}>
        <PressableScale
          haptic="selection"
          scaleTo={0.99}
          onPress={onOpen}
          disabled={disabled}
          style={styles.mealRowClickable}
          accessibilityLabel={`${meal.name}, ${formatNumber(meal.calories)} calories. Tap to edit`}
        >
          <View style={styles.mealInfo}>
            <Text style={styles.mealName} numberOfLines={1}>
              {meal.name}
            </Text>
            <View style={styles.macroChips}>
              <MacroChip letter="P" value={meal.protein_g} color={colors.protein} />
              <MacroChip letter="C" value={meal.carbs_g} color={colors.carbs} />
              <MacroChip letter="F" value={meal.fat_g} color={colors.fat} />
              {meal.servings ? (
                <Text style={styles.servingsTag}>
                  {meal.servings} {meal.servings === 1 ? 'serving' : 'servings'}
                </Text>
              ) : null}
            </View>
          </View>
          <Text style={styles.mealCalories}>{formatNumber(meal.calories)}</Text>
        </PressableScale>

        <PressableScale
          haptic="light"
          onPress={onDelete}
          disabled={disabled}
          style={styles.deleteBtn}
          accessibilityLabel={`Delete ${meal.name}`}
        >
          <Trash2 size={16} color={colors.textMuted} />
        </PressableScale>
      </View>
    </SwipeDeleteRow>
  );
}

interface MealGroupCardProps {
  type: MealEntry['meal_type'];
  items: MealEntry[];
  calories: number;
  index: number;
  disabled: boolean;
  onQuickAdd: () => void;
  onAdd: () => void;
  onOpenMeal: (meal: MealEntry) => void;
  onDeleteMeal: (meal: MealEntry) => void;
}

export function MealGroupCard({
  type,
  items,
  calories,
  index,
  disabled,
  onQuickAdd,
  onAdd,
  onOpenMeal,
  onDeleteMeal,
}: MealGroupCardProps) {
  const { colors } = useTheme();
  const styles = useNutritionStyles();
  const meta = MEAL_META[type] ?? MEAL_META.SNACK;
  const Icon = meta.icon;

  return (
    <Animated.View entering={FadeInDown.delay(60 + (4 + index) * 70).duration(420)}>
      <Card style={styles.mealGroupCard}>
        <View style={styles.mealGroupHeader}>
          <View style={[styles.mealGroupIcon, { backgroundColor: `${colors[meta.color]}22` }]}>
            <Icon size={16} color={colors[meta.color]} />
          </View>
          <Text style={styles.mealGroupTitle}>{meta.label}</Text>
          <Text style={styles.mealGroupKcal}>{formatNumber(calories)} kcal</Text>
          <PressableScale
            haptic="selection"
            onPress={onQuickAdd}
            style={styles.groupQuickAddBtn}
            accessibilityLabel={`Quick add calories to ${meta.label}`}
          >
            <Zap size={14} color={colors.amber} />
          </PressableScale>
          <PressableScale
            haptic="selection"
            onPress={onAdd}
            style={styles.groupAddBtn}
            accessibilityLabel={`Add to ${meta.label}`}
          >
            <Plus size={16} color={colors.primaryLight} />
          </PressableScale>
        </View>

        {items.map((meal, mi) => (
          <Animated.View
            key={meal.id}
            entering={FadeInDown.delay(mi * 40).duration(280)}
            layout={LinearTransition.duration(220)}
          >
            <MealRow
              meal={meal}
              bordered={mi > 0}
              disabled={disabled}
              onOpen={() => onOpenMeal(meal)}
              onDelete={() => onDeleteMeal(meal)}
            />
          </Animated.View>
        ))}
      </Card>
    </Animated.View>
  );
}
