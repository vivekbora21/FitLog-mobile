import React from 'react';
import { View, Text } from 'react-native';
import { Plus } from 'lucide-react-native';
import { Badge, Card, PressableScale, ProgressBar } from '../ui';
import { useTheme } from '../../theme';
import { formatNumber } from '../../types';
import type { NutritionHistoryDay } from '../../types';
import { parseDateKey, shiftDateKey, toDateKey } from '../../lib/format';
import { useNutritionStyles } from './nutrition.styles';

export function NutritionHistoryCard({
  item,
  isSelected,
  activePlanMode,
  activeTargetType,
  onSelect,
  onLogMeal,
}: {
  item: NutritionHistoryDay;
  isSelected: boolean;
  activePlanMode?: string;
  activeTargetType?: 'MAX' | 'MIN' | 'TARGET';
  onSelect: () => void;
  onLogMeal: () => void;
}) {
  const { colors } = useTheme();
  const styles = useNutritionStyles();
  const parsed = parseDateKey(item.date);
  const dayOfMonth = parsed.getDate();
  const monthShort = parsed.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
  const weekday = parsed.toLocaleDateString('en-US', { weekday: 'short' });
  const todayKey = toDateKey(new Date());
  const isToday = item.date === todayKey;
  const isYesterday = item.date === shiftDateKey(todayKey, -1);

  const calConsumed = item.total_calories || 0;
  const calTarget = item.target_calories || 2200;
  const pct = Math.round((calConsumed / Math.max(1, calTarget)) * 100);
  const calDiff = calConsumed - calTarget;

  const itemMode = item.mode || activePlanMode || 'CUT';
  const itemTargetType =
    item.target_type ||
    activeTargetType ||
    (itemMode === 'BULK' ? 'MIN' : itemMode === 'CUT' ? 'MAX' : 'TARGET');
  const isItemBulk = itemTargetType === 'MIN' || itemMode === 'BULK';
  const isItemCut = itemTargetType === 'MAX' || itemMode === 'CUT';

  const targetProtein = item.target_protein || 160;
  const targetCarbs = item.target_carbs || 240;
  const targetFat = item.target_fat || 65;
  const targetWater = item.target_water || 2500;
  const isProteinMet = item.total_protein >= targetProtein;
  const proteinPct = Math.round((item.total_protein / Math.max(1, targetProtein)) * 100);

  const renderBadge = () => {
    if (isSelected) return <Badge label="Viewing" tone="cyan" />;
    if (!item.has_logged) return <Badge label="Open Day" tone="slate" />;
    if (isItemBulk) {
      if (calConsumed >= calTarget) {
        if (calDiff > 500) {
          return <Badge label={`+${formatNumber(calDiff)} kcal (high surplus)`} tone="amber" />;
        }
        return (
          <Badge
            label={calDiff === 0 ? 'Min Target Met' : `+${formatNumber(calDiff)} surplus met`}
            tone="emerald"
          />
        );
      }
      const needed = calTarget - calConsumed;
      if (needed <= 150) {
        return <Badge label={`${formatNumber(needed)} kcal to min`} tone="emerald" />;
      }
      return <Badge label={`${formatNumber(needed)} kcal needed (min)`} tone="amber" />;
    }
    if (isItemCut) {
      if (calDiff > 0) {
        return <Badge label={`${formatNumber(calDiff)} kcal over deficit`} tone="amber" />;
      }
      const under = Math.abs(calDiff);
      if (under <= 100) {
        return <Badge label="On Deficit Target" tone="emerald" />;
      }
      return <Badge label={`${formatNumber(under)} kcal under max`} tone="cyan" />;
    }
    if (calDiff >= -150 && calDiff <= 150) return <Badge label="On Target" tone="emerald" />;
    if (calDiff > 150) return <Badge label={`${formatNumber(calDiff)} kcal over`} tone="amber" />;
    return <Badge label={`${formatNumber(Math.abs(calDiff))} kcal left`} tone="cyan" />;
  };

  const getBarColor = () => {
    if (pct === 0) return 'transparent';
    if (isItemBulk) {
      if (pct >= 100) return pct > 125 ? colors.amber : colors.success;
      if (pct >= 80) return colors.primaryLight;
      return colors.amber;
    }
    if (isItemCut) {
      if (pct > 105) return colors.warning;
      if (pct >= 85) return colors.primaryLight;
      return colors.cyan;
    }
    return pct > 110 ? colors.warning : pct >= 85 ? colors.primaryLight : colors.cyan;
  };

  return (
    <Card style={[styles.historyCard, isSelected && styles.historyCardSelected]}>
      <PressableScale
        haptic="selection"
        scaleTo={0.99}
        onPress={onSelect}
        style={styles.historyCardPressable}
        accessibilityLabel={`Nutrition for ${item.date}. ${calConsumed} of ${calTarget} calories. Tap to view.`}
      >
        <View style={styles.historyCardTopRow}>
          <View style={[styles.historyDateTile, isSelected && styles.historyDateTileActive]}>
            <Text style={styles.historyDateMonth}>{monthShort}</Text>
            <Text style={styles.historyDateDay}>{dayOfMonth}</Text>
            {item.program_day_number ? (
              <View style={styles.historyProgDayBadge}>
                <Text style={styles.historyProgDayText}>D{item.program_day_number}</Text>
              </View>
            ) : (
              <Text style={styles.historyDateWeekday}>{weekday}</Text>
            )}
          </View>

          <View style={styles.historyHeaderCol}>
            <View style={styles.historyHeaderTitleRow}>
              <Text style={styles.historyDayTitle} numberOfLines={1}>
                {isToday
                  ? `Today · ${weekday}, ${dayOfMonth} ${monthShort}`
                  : isYesterday
                    ? `Yesterday · ${weekday}, ${dayOfMonth} ${monthShort}`
                    : `${weekday}, ${dayOfMonth} ${monthShort}`}
              </Text>
              {renderBadge()}
            </View>

            <View style={styles.historyCalRow}>
              <Text style={styles.historyCalText}>
                {formatNumber(calConsumed)}
                <Text style={styles.historyCalTargetText}>
                  {isItemBulk
                    ? ` / min ${formatNumber(calTarget)} kcal`
                    : isItemCut
                      ? ` / max ${formatNumber(calTarget)} kcal`
                      : ` / ${formatNumber(calTarget)} kcal`}
                </Text>
              </Text>
              <Text
                style={[
                  styles.historyCalPct,
                  isItemBulk && pct >= 100 && { color: colors.success },
                  isItemCut && pct > 105 && { color: colors.warning },
                ]}
              >
                {pct}%
              </Text>
            </View>
            <ProgressBar
              percentage={pct}
              color={getBarColor()}
              height={5}
              delay={80}
              style={styles.historyProgressBar}
            />
          </View>
        </View>

        {item.has_logged ? (
          <View style={styles.historyBody}>
            <View style={styles.historyMacrosRow}>
              <View style={[styles.historyMacroPill, isProteinMet && styles.historyMacroPillSuccess]}>
                <View
                  style={[
                    styles.historyMacroDot,
                    { backgroundColor: isProteinMet ? colors.success : colors.protein },
                  ]}
                />
                <Text style={styles.historyMacroText}>
                  P: {Math.round(item.total_protein)}
                  <Text style={styles.historyMacroTargetText}>/{Math.round(targetProtein)}g</Text>
                </Text>
                {isProteinMet ? (
                  <Text style={styles.historyMacroMetTag}>✓</Text>
                ) : (
                  <Text style={styles.historyMacroPctTag}>{proteinPct}%</Text>
                )}
              </View>
              <View style={styles.historyMacroPill}>
                <View style={[styles.historyMacroDot, { backgroundColor: colors.carbs }]} />
                <Text style={styles.historyMacroText}>
                  C: {Math.round(item.total_carbs)}
                  <Text style={styles.historyMacroTargetText}>/{Math.round(targetCarbs)}g</Text>
                </Text>
              </View>
              <View style={styles.historyMacroPill}>
                <View style={[styles.historyMacroDot, { backgroundColor: colors.fat }]} />
                <Text style={styles.historyMacroText}>
                  F: {Math.round(item.total_fat)}
                  <Text style={styles.historyMacroTargetText}>/{Math.round(targetFat)}g</Text>
                </Text>
              </View>
              {item.water_consumed_ml > 0 && (
                <View style={styles.historyMacroPill}>
                  <View style={[styles.historyMacroDot, { backgroundColor: colors.blue }]} />
                  <Text style={styles.historyMacroText}>
                    {(item.water_consumed_ml / 1000).toFixed(1)}
                    <Text style={styles.historyMacroTargetText}>/{(targetWater / 1000).toFixed(1)}L</Text>
                  </Text>
                </View>
              )}
            </View>

            {item.meals.length > 0 && (
              <Text style={styles.historyMealsPreview} numberOfLines={1}>
                {item.meals.map((m) => m.name).join(' · ')}
              </Text>
            )}
          </View>
        ) : null}
      </PressableScale>

      {!item.has_logged ? (
        <View style={styles.historyEmptyRow}>
          <PressableScale
            haptic="selection"
            scaleTo={0.99}
            onPress={onSelect}
            style={styles.historyEmptyTextPressable}
            accessibilityLabel={`View nutrition details for ${item.date}`}
          >
            <Text style={styles.historyEmptyText}>No meals or water logged for this day</Text>
          </PressableScale>
          <PressableScale
            haptic="selection"
            onPress={onLogMeal}
            style={styles.historyLogBtn}
            accessibilityLabel={`Log food for ${item.date}`}
          >
            <Plus size={14} color="#FFFFFF" strokeWidth={2.5} />
            <Text style={styles.historyLogBtnText}>Log food</Text>
          </PressableScale>
        </View>
      ) : null}
    </Card>
  );
}
