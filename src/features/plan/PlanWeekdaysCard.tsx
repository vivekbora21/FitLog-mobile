import React, { useState } from 'react';
import { View, Text } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Button, Card, PressableScale } from '../../components/ui';
import { WEEKDAY_OPTIONS } from '../../components/plan-wizard';
import { usePlanStyles } from './plan.styles';

interface PlanWeekdaysCardProps {
  weekdays?: number[] | null;
  saving: boolean;
  onSave: (weekdays: number[]) => Promise<unknown>;
}

export function PlanWeekdaysCard({ weekdays, saving, onSave }: PlanWeekdaysCardProps) {
  const styles = usePlanStyles();
  const [editingWeekdays, setEditingWeekdays] = useState(false);
  const [draftWeekdays, setDraftWeekdays] = useState<number[]>([]);

  const toggleDraftWeekday = (dayValue: number) => {
    setDraftWeekdays((prev) =>
      prev.includes(dayValue)
        ? prev.filter((d) => d !== dayValue)
        : [...prev, dayValue].sort((a, b) => a - b)
    );
  };

  return (
    <Animated.View entering={FadeInDown.delay(120).duration(420)}>
      <Card elevated style={styles.overviewCard}>
        <View style={styles.overviewRow}>
          <Text style={styles.overviewStrong}>Weekly Split &amp; Rest Days</Text>
          {!editingWeekdays ? (
            <PressableScale
              haptic="selection"
              onPress={() => {
                setDraftWeekdays(weekdays ?? []);
                setEditingWeekdays(true);
              }}
            >
              <Text style={styles.editLink}>Edit</Text>
            </PressableScale>
          ) : null}
        </View>

        {!editingWeekdays ? (
          <View style={styles.splitPreviewWrap}>
            <View style={styles.splitPillsRow}>
              {WEEKDAY_OPTIONS.map((w) => {
                const isTrain = Boolean(weekdays?.includes(w.value));
                return (
                  <View
                    key={w.value}
                    style={[styles.splitDayPill, isTrain && styles.splitDayPillActive]}
                  >
                    <Text style={[styles.splitDayTxt, isTrain && styles.splitDayTxtActive]}>
                      {w.label}
                    </Text>
                  </View>
                );
              })}
            </View>
            <Text style={styles.overviewMuted}>
              {weekdays && weekdays.length
                ? `Training ${weekdays.length} day${weekdays.length === 1 ? '' : 's'}/week · rest on ${
                    WEEKDAY_OPTIONS.filter((w) => !weekdays.includes(w.value))
                      .map((w) => w.label)
                      .join(', ') || 'none'
                  }`
                : 'No upcoming training days scheduled.'}
            </Text>
          </View>
        ) : (
          <>
            <Text style={styles.overviewMuted}>
              Pick your training days — everything else becomes rest.
            </Text>
            <View style={styles.weekdayRow}>
              {WEEKDAY_OPTIONS.map((w) => {
                const selected = draftWeekdays.includes(w.value);
                return (
                  <PressableScale
                    key={w.value}
                    haptic="selection"
                    onPress={() => toggleDraftWeekday(w.value)}
                    style={[styles.weekdayChip, selected && styles.weekdayChipSelected]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={w.label}
                  >
                    <Text style={[styles.weekdayText, selected && styles.weekdayTextSelected]}>
                      {w.label}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
            <View style={styles.weekdayActionsRow}>
              <Button
                title="Cancel"
                variant="ghost"
                onPress={() => setEditingWeekdays(false)}
                disabled={saving}
              />
              <Button
                title="Save"
                onPress={async () => {
                  try {
                    await onSave(draftWeekdays);
                    setEditingWeekdays(false);
                  } catch {
                    // Alert handled by mutation onError; preserve draft for retry.
                  }
                }}
                loading={saving}
                disabled={draftWeekdays.length === 0}
              />
            </View>
          </>
        )}
      </Card>
    </Animated.View>
  );
}
