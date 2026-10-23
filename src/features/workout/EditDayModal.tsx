import React, { useState } from 'react';
import { Alert, Modal, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowUp, Plus, Trash2, X } from 'lucide-react-native';
import { api, extractErrorMessage } from '../../api/client';
import { Button, Input, PressableScale } from '../../components/ui';
import { makeStyles, radius, spacing, useTheme } from '../../theme';
import { haptics } from '../../lib/haptics';
import { invalidateWorkoutData } from '../../lib/queries';
import { ExercisePicker, PickedExercise } from './ExercisePicker';

export interface EditableExercise {
  exercise_id: string;
  exercise_name: string;
  primary_muscle?: string;
  target_sets: number;
  target_reps: string;
  rest_seconds: number;
  target_rpe?: number | null;
  suggested_weight_kg?: number | null;
  focus?: string;
  notes?: string;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  dayNumber: number;
  dayLabel?: string;
  initialExercises: EditableExercise[];
}

export function EditDayModal({ visible, onClose, dayNumber, dayLabel, initialExercises }: Props) {
  const { colors } = useTheme();
  const styles = useStyles();
  const queryClient = useQueryClient();
  // The parent remounts this component (via a changing `key`) each time it's
  // opened, so this lazy initializer re-seeds from the day's current
  // exercises on every open without needing an effect to synchronize it.
  const [rows, setRows] = useState<EditableExercise[]>(() => initialExercises.map((ex) => ({ ...ex })));
  const [pickerVisible, setPickerVisible] = useState(false);

  const updateRow = (idx: number, patch: Partial<EditableExercise>) => {
    setRows((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const removeRow = (idx: number) => {
    haptics.light();
    setRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const moveUp = (idx: number) => {
    if (idx === 0) return;
    haptics.selection();
    setRows((prev) => {
      const next = [...prev];
      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
      return next;
    });
  };

  const addExercise = (picked: PickedExercise) => {
    setRows((prev) => [
      ...prev,
      {
        exercise_id: picked.id,
        exercise_name: picked.name,
        primary_muscle: picked.muscle,
        target_sets: 3,
        target_reps: '8-12',
        rest_seconds: 90,
        target_rpe: null,
        suggested_weight_kg: null,
        focus: '',
        notes: '',
      },
    ]);
    setPickerVisible(false);
  };

  const mutation = useMutation({
    mutationFn: () =>
      api.editProgramDay({
        day_number: dayNumber,
        exercises: rows.map((row) => ({
          exercise_id: row.exercise_id,
          target_sets: Number(row.target_sets) || 1,
          target_reps: row.target_reps || '8-12',
          rest_seconds: Number(row.rest_seconds) || 0,
          target_rpe:
            row.target_rpe === null || row.target_rpe === undefined || (row.target_rpe as any) === ''
              ? null
              : Number(row.target_rpe),
          suggested_weight_kg:
            row.suggested_weight_kg === null || row.suggested_weight_kg === undefined || (row.suggested_weight_kg as any) === ''
              ? null
              : Number(row.suggested_weight_kg),
          focus: row.focus || '',
          notes: row.notes || '',
        })),
      }),
    onSuccess: async () => {
      haptics.success();
      await invalidateWorkoutData(queryClient);
      onClose();
    },
    onError: (err) => {
      haptics.error();
      Alert.alert("Couldn't save your changes", extractErrorMessage(err));
    },
  });

  const handleSave = () => {
    if (rows.length === 0) {
      Alert.alert('Add at least one exercise', 'Delete the plan instead if you want to leave this day empty.');
      return;
    }
    mutation.mutate();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            Edit Day {dayNumber}{dayLabel ? ` · ${dayLabel}` : ''}
          </Text>
          <PressableScale haptic="selection" onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close">
            <X size={20} color={colors.textPrimary} />
          </PressableScale>
        </View>

        <Text style={styles.hint}>
          Changes apply only to this day — other days using the same routine are not affected.
        </Text>

        <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
          {rows.length === 0 ? (
            <Text style={styles.emptyState}>No exercises yet. Add one below.</Text>
          ) : (
            rows.map((row, idx) => (
              <View key={`${row.exercise_id}-${idx}`} style={styles.row}>
                <View style={styles.rowTop}>
                  <View style={styles.flex}>
                    <Text style={styles.rowName}>{row.exercise_name}</Text>
                    {row.primary_muscle ? <Text style={styles.rowMuscle}>{row.primary_muscle}</Text> : null}
                  </View>
                  <View style={styles.rowActions}>
                    <PressableScale
                      haptic="none"
                      onPress={() => moveUp(idx)}
                      style={[styles.iconBtn, idx === 0 && styles.iconBtnDisabled]}
                      disabled={idx === 0}
                      accessibilityLabel="Move up"
                    >
                      <ArrowUp size={15} color={idx === 0 ? colors.textMuted : colors.textSecondary} />
                    </PressableScale>
                    <PressableScale
                      haptic="none"
                      onPress={() => removeRow(idx)}
                      style={styles.iconBtn}
                      accessibilityLabel="Remove exercise"
                    >
                      <Trash2 size={15} color={colors.error} />
                    </PressableScale>
                  </View>
                </View>

                <View style={styles.fieldRow}>
                  <Input
                    label="Sets"
                    keyboardType="number-pad"
                    value={String(row.target_sets)}
                    onChangeText={(v) => updateRow(idx, { target_sets: Number(v.replace(/[^0-9]/g, '')) || 0 })}
                    containerStyle={styles.fieldSm}
                  />
                  <Input
                    label="Reps"
                    value={row.target_reps}
                    onChangeText={(v) => updateRow(idx, { target_reps: v })}
                    containerStyle={styles.fieldSm}
                  />
                  <Input
                    label="Rest (s)"
                    keyboardType="number-pad"
                    value={String(row.rest_seconds)}
                    onChangeText={(v) => updateRow(idx, { rest_seconds: Number(v.replace(/[^0-9]/g, '')) || 0 })}
                    containerStyle={styles.fieldSm}
                  />
                </View>
                <View style={styles.fieldRow}>
                  <Input
                    label="RPE"
                    keyboardType="decimal-pad"
                    value={row.target_rpe != null ? String(row.target_rpe) : ''}
                    onChangeText={(v) => updateRow(idx, { target_rpe: v === '' ? null : Number(v) })}
                    containerStyle={styles.fieldSm}
                  />
                  <Input
                    label="Load (kg)"
                    keyboardType="decimal-pad"
                    value={row.suggested_weight_kg != null ? String(row.suggested_weight_kg) : ''}
                    onChangeText={(v) => updateRow(idx, { suggested_weight_kg: v === '' ? null : Number(v) })}
                    containerStyle={styles.fieldSm}
                  />
                </View>
                <Input
                  placeholder="Coaching note (optional)"
                  value={row.notes || ''}
                  onChangeText={(v) => updateRow(idx, { notes: v })}
                  containerStyle={styles.noteField}
                />
              </View>
            ))
          )}

          <Button
            title="Add exercise"
            variant="outline"
            icon={<Plus size={16} color={colors.primaryLight} />}
            iconPosition="left"
            onPress={() => setPickerVisible(true)}
            style={styles.addBtn}
          />
        </ScrollView>

        <View style={styles.footer}>
          <Button title="Cancel" variant="secondary" onPress={onClose} disabled={mutation.isPending} style={styles.footerBtn} />
          <Button
            title="Save changes"
            onPress={handleSave}
            loading={mutation.isPending}
            style={styles.footerBtn}
          />
        </View>
      </SafeAreaView>

      <ExercisePicker
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        onPick={addExercise}
        selectedIds={rows.map((r) => r.exercise_id)}
      />
    </Modal>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  title: {
    flex: 1,
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: {
    fontSize: 12,
    color: colors.textMuted,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
  },
  emptyState: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
  row: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  rowName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  rowMuscle: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  rowActions: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  iconBtn: {
    width: 30,
    height: 30,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnDisabled: {
    opacity: 0.4,
  },
  fieldRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  fieldSm: {
    flex: 1,
    marginBottom: 0,
  },
  noteField: {
    marginBottom: 0,
  },
  addBtn: {
    marginTop: spacing.sm,
  },
  footer: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerBtn: {
    flex: 1,
  },
}));
