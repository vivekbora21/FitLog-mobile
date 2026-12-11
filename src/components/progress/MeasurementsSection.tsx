import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Calendar, ChevronDown, ChevronUp, Plus, Ruler, Trash2, X } from 'lucide-react-native';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PeriodFilter,
  PressableScale,
  SwipeDeleteRow,
} from '../ui';
import { HBarChart, LineChart, type HBarDatum } from '../charts';
import { radius, useTheme } from '../../theme';
import { formatDayLabel } from '../../lib/format';
import type { BodyMeasurement } from '../../types';
import { useStyles } from './progress.styles';
import { HISTORY_PAGE_SIZE, enter } from './weightMath';

type MeasurementSite = 'waist' | 'chest' | 'arms' | 'hips' | 'thighs';
// Recomposition convention: a shrinking waist/hips and growing chest/arms are progress.
// Thighs can go either way depending on the goal, so they stay neutral.
const MEASUREMENT_SITES: {
  key: MeasurementSite;
  label: string;
  field: keyof BodyMeasurement;
  better: 'down' | 'up' | null;
}[] = [
  { key: 'waist', label: 'Waist', field: 'waist_cm', better: 'down' },
  { key: 'chest', label: 'Chest', field: 'chest_cm', better: 'up' },
  { key: 'arms', label: 'Arms', field: 'arms_cm', better: 'up' },
  { key: 'hips', label: 'Hips', field: 'hips_cm', better: 'down' },
  { key: 'thighs', label: 'Thighs', field: 'thighs_cm', better: null },
];
const MEASUREMENT_SITE_OPTIONS = MEASUREMENT_SITES.map((s) => ({ value: s.key, label: s.label }));

type MeasurementPeriod = '3M' | '6M' | '1Y' | 'ALL';
const MEASUREMENT_PERIOD_OPTIONS: { value: MeasurementPeriod; label: string }[] = [
  { value: '3M', label: '3M' },
  { value: '6M', label: '6M' },
  { value: '1Y', label: '1Y' },
  { value: 'ALL', label: 'ALL' },
];

export function MeasurementsSection({
  measurements,
  isLogging,
  setIsLogging,
  date,
  setDate,
  waist,
  setWaist,
  chest,
  setChest,
  arms,
  setArms,
  hips,
  setHips,
  thighs,
  setThighs,
  notes,
  setNotes,
  onSave,
  isSaving,
  onDelete,
  isLoading,
}: {
  measurements: BodyMeasurement[];
  isLogging: boolean;
  setIsLogging: (v: boolean) => void;
  date: string;
  setDate: (v: string) => void;
  waist: string;
  setWaist: (v: string) => void;
  chest: string;
  setChest: (v: string) => void;
  arms: string;
  setArms: (v: string) => void;
  hips: string;
  setHips: (v: string) => void;
  thighs: string;
  setThighs: (v: string) => void;
  notes: string;
  setNotes: (v: string) => void;
  onSave: () => void;
  isSaving: boolean;
  onDelete: (id: string) => void;
  isLoading: boolean;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [showAllLogs, setShowAllLogs] = useState(false);
  const [mCardFocus, setMCardFocus] = useState<'ALL' | 'CHARTS' | 'LOGS'>('ALL');
  const visibleMeasurements = showAllLogs
    ? measurements
    : measurements.slice(0, HISTORY_PAGE_SIZE);
  // Sort oldest to newest for delta calculations
  const chrono = useMemo(() => {
    return [...measurements].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );
  }, [measurements]);

  // Key site delta calculations
  const calculateDelta = (key: keyof BodyMeasurement) => {
    const list = chrono.filter((m) => m[key] != null);
    if (list.length === 0) return null;
    const first = list[0][key] as number;
    const latest = list[list.length - 1][key] as number;
    const delta = Math.round((latest - first) * 10) / 10;
    return { first, latest, delta };
  };

  const changeChartData: HBarDatum[] = MEASUREMENT_SITES.flatMap((site) => {
    const d = calculateDelta(site.field);
    if (!d) return [];
    const improving = site.better === 'down' ? d.delta < 0 : site.better === 'up' ? d.delta > 0 : null;
    return [
      {
        key: site.key,
        label: site.label,
        sublabel: `${d.latest} cm now`,
        value: d.delta,
        color:
          d.delta === 0 || improving == null
            ? colors.cyan
            : improving
              ? colors.primaryLight
              : colors.amber,
      },
    ];
  });

  const [measurementSite, setMeasurementSite] = useState<MeasurementSite>('waist');
  const [measurementPeriod, setMeasurementPeriod] = useState<MeasurementPeriod>('ALL');
  const siteConfig = MEASUREMENT_SITES.find((s) => s.key === measurementSite)!;

  const scopedMeasurements = useMemo(() => {
    if (chrono.length === 0) return [];
    if (measurementPeriod === 'ALL' || chrono.length <= 1) return chrono;
    const now = new Date();
    const daysMap: Record<MeasurementPeriod, number> = { '3M': 90, '6M': 180, '1Y': 365, ALL: 99999 };
    const cutoffTime = now.getTime() - daysMap[measurementPeriod] * 24 * 60 * 60 * 1000;
    const filtered = chrono.filter((m) => new Date(m.date).getTime() >= cutoffTime);
    return filtered.length > 0 ? filtered : chrono;
  }, [chrono, measurementPeriod]);

  const siteChartData = useMemo(
    () =>
      scopedMeasurements
        .filter((m) => m[siteConfig.field] != null)
        .map((m) => ({ value: m[siteConfig.field] as number, date: m.date })),
    [scopedMeasurements, siteConfig]
  );

  const showMeasureCharts = mCardFocus === 'ALL' || mCardFocus === 'CHARTS';
  const showMeasureLogs = mCardFocus === 'ALL' || mCardFocus === 'LOGS';

  return (
    <View style={styles.sectionWrap}>
      {/* Measurements Card Management Bar */}
      <View style={styles.cardManagerBar}>
        {(
          [
            { key: 'ALL', label: 'All Cards' },
            { key: 'CHARTS', label: 'Charts' },
            { key: 'LOGS', label: `Logbook (${measurements.length})` },
          ] as const
        ).map((item) => {
          const active = mCardFocus === item.key;
          return (
            <PressableScale
              key={item.key}
              haptic="selection"
              onPress={() => setMCardFocus(item.key)}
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

      {showMeasureCharts && changeChartData.length > 0 && (
        <Animated.View entering={enter(0)}>
          <Card elevated style={styles.chartCard}>
            <View style={styles.cardHeader}>
              <View>
                <Text style={styles.cardEyebrow}>Circumferences</Text>
                <Text style={styles.cardTitle}>Change Since First Log</Text>
              </View>
              <Badge label={`${measurements.length} logs`} tone="cyan" />
            </View>
            <HBarChart
              data={changeChartData}
              signed
              unit=" cm"
              accessibilityLabel="Change in each body measurement since the first log"
            />
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: colors.primaryLight }]} />
                <Text style={styles.legendText}>Progress</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: colors.amber }]} />
                <Text style={styles.legendText}>Opposite way</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: colors.cyan }]} />
                <Text style={styles.legendText}>Neutral</Text>
              </View>
            </View>
          </Card>
        </Animated.View>
      )}

      {/* Trend Chart */}
      {showMeasureCharts && (
      <Animated.View entering={enter(1)}>
        <Card elevated style={styles.chartCard}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.cardEyebrow}>Body Composition</Text>
              <Text style={styles.cardTitle}>{siteConfig.label} Over Time</Text>
            </View>
            <Badge
              label={`${siteChartData.length} log${siteChartData.length === 1 ? '' : 's'}`}
              tone="cyan"
            />
          </View>

          <View style={styles.periodFilterWrap}>
            <PeriodFilter
              options={MEASUREMENT_SITE_OPTIONS}
              value={measurementSite}
              onChange={setMeasurementSite}
              accessibilityLabel="Measurement site"
            />
          </View>

          <View style={styles.periodFilterWrap}>
            <PeriodFilter
              options={MEASUREMENT_PERIOD_OPTIONS}
              value={measurementPeriod}
              onChange={setMeasurementPeriod}
              size="sm"
              accessibilityLabel="Measurement chart period"
            />
          </View>

          <LineChart
            data={siteChartData}
            color={colors.cyan}
            unit="cm"
            emptyState={{
              icon: <Ruler size={24} color={colors.textMuted} />,
              title: `No ${siteConfig.label.toLowerCase()} measurements yet`,
              subtitle: 'Log tape measurements to see your trend here.',
            }}
            accessibilityLabel={`${siteConfig.label} measurement trend chart`}
          />
        </Card>
      </Animated.View>
      )}

      {/* Collapsible Measurement Logger */}
      {isLogging && (
        <Animated.View entering={enter(1)}>
          <Card elevated highlighted style={styles.logFormCard}>
            <View style={styles.formHeader}>
              <Text style={styles.formTitle}>Record Circumferences (cm)</Text>
              <PressableScale onPress={() => setIsLogging(false)}>
                <X size={18} color={colors.textMuted} />
              </PressableScale>
            </View>

            <Input
              label="Date (YYYY-MM-DD)"
              value={date}
              onChangeText={setDate}
              containerStyle={styles.formInputSpacing}
            />

            <View style={styles.formRow}>
              <Input
                label="Waist (cm)"
                keyboardType="decimal-pad"
                value={waist}
                onChangeText={setWaist}
                containerStyle={styles.half}
              />
              <Input
                label="Chest (cm)"
                keyboardType="decimal-pad"
                value={chest}
                onChangeText={setChest}
                containerStyle={styles.half}
              />
            </View>

            <View style={styles.formRow}>
              <Input
                label="Arms (cm)"
                keyboardType="decimal-pad"
                value={arms}
                onChangeText={setArms}
                containerStyle={styles.half}
              />
              <Input
                label="Hips (cm)"
                keyboardType="decimal-pad"
                value={hips}
                onChangeText={setHips}
                containerStyle={styles.half}
              />
            </View>

            <View style={styles.formRow}>
              <Input
                label="Thighs (cm)"
                keyboardType="decimal-pad"
                value={thighs}
                onChangeText={setThighs}
                containerStyle={styles.half}
              />
              <Input
                label="Notes"
                placeholder="Optional notes"
                value={notes}
                onChangeText={setNotes}
                containerStyle={styles.half}
              />
            </View>

            <Button
              title="Save Measurements"
              size="md"
              loading={isSaving}
              onPress={onSave}
              style={styles.saveBtn}
            />
          </Card>
        </Animated.View>
      )}

      {/* Measurement Logs List */}
      {showMeasureLogs && (
      <Animated.View entering={enter(2)} style={styles.historyWrap}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Measurement Logbook</Text>
          {!isLogging && (
            <PressableScale
              haptic="selection"
              onPress={() => setIsLogging(true)}
              style={styles.quickAddLink}
            >
              <Plus size={14} color={colors.primaryLight} />
              <Text style={styles.quickAddLinkText}>Add Measures</Text>
            </PressableScale>
          )}
        </View>

        {measurements.length === 0 ? (
          <EmptyState
            icon={<Ruler size={28} color={colors.cyan} />}
            title="No tape measurements yet"
            description="Log tape circumferences (waist, arms, chest) every 2–4 weeks to monitor muscular hypertrophy and fat loss."
            action={
              <Button
                title="Log First Measurements"
                icon={<Plus size={16} color="#FFFFFF" />}
                iconPosition="left"
                onPress={() => setIsLogging(true)}
              />
            }
          />
        ) : (
          <View style={styles.mLogList}>
            {visibleMeasurements.map((entry) => (
              <SwipeDeleteRow
                key={entry.id}
                borderRadius={radius.md}
                onDelete={() => onDelete(entry.id)}
              >
              <Card elevated style={styles.mLogCard}>
                <View style={styles.mLogHeader}>
                  <View style={styles.historyDateBox}>
                    <Calendar size={14} color={colors.cyan} />
                    <Text style={styles.historyDate}>{formatDayLabel(entry.date)}</Text>
                  </View>
                  <PressableScale
                    haptic="medium"
                    onPress={() => onDelete(entry.id)}
                    style={styles.historyDeleteBtn}
                  >
                    <Trash2 size={16} color={colors.textMuted} />
                  </PressableScale>
                </View>

                <View style={styles.mPillGrid}>
                  {entry.waist_cm != null && (
                    <View style={styles.mPill}>
                      <Text style={styles.mPillLabel}>Waist</Text>
                      <Text style={styles.mPillVal}>{entry.waist_cm} cm</Text>
                    </View>
                  )}
                  {entry.chest_cm != null && (
                    <View style={styles.mPill}>
                      <Text style={styles.mPillLabel}>Chest</Text>
                      <Text style={styles.mPillVal}>{entry.chest_cm} cm</Text>
                    </View>
                  )}
                  {entry.arms_cm != null && (
                    <View style={styles.mPill}>
                      <Text style={styles.mPillLabel}>Arms</Text>
                      <Text style={styles.mPillVal}>{entry.arms_cm} cm</Text>
                    </View>
                  )}
                  {entry.thighs_cm != null && (
                    <View style={styles.mPill}>
                      <Text style={styles.mPillLabel}>Thighs</Text>
                      <Text style={styles.mPillVal}>{entry.thighs_cm} cm</Text>
                    </View>
                  )}
                  {entry.hips_cm != null && (
                    <View style={styles.mPill}>
                      <Text style={styles.mPillLabel}>Hips</Text>
                      <Text style={styles.mPillVal}>{entry.hips_cm} cm</Text>
                    </View>
                  )}
                </View>

                {entry.notes ? (
                  <Text style={styles.mNotesText}>“{entry.notes}”</Text>
                ) : null}
              </Card>
              </SwipeDeleteRow>
            ))}
          </View>
        )}

        {measurements.length > HISTORY_PAGE_SIZE && (
          <PressableScale
            haptic="selection"
            onPress={() => setShowAllLogs((v) => !v)}
            style={styles.showMoreBtn}
            accessibilityLabel={showAllLogs ? 'Show fewer entries' : 'Show all entries'}
          >
            <Text style={styles.showMoreText}>
              {showAllLogs ? 'Show less' : `Show all ${measurements.length} entries`}
            </Text>
            {showAllLogs ? (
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
// STYLES
// ==========================================

