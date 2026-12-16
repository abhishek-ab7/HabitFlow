import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Dumbbell, Pill } from 'lucide-react-native';
import type { LifeOsAnalyticsSnapshot } from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card, Chip, ProgressBar, SectionHeader } from '../ui';
import { formatInr } from '../finance/finance-format';
import { SvgBarChart, SvgLineChart } from './SvgCharts';

export interface FitnessAnalyticsTabProps {
  snapshot: LifeOsAnalyticsSnapshot;
}

export function FitnessAnalyticsTab({ snapshot }: FitnessAnalyticsTabProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { fitness } = snapshot;
  const [fuelMetric, setFuelMetric] = useState<'protein' | 'calories'>('protein');

  const weightSeries = useMemo(
    () =>
      fitness.rollingWeight.points.slice(-21).map((p) => ({
        label: p.date.slice(5),
        value: p.rolling7DayAvg,
      })),
    [fitness.rollingWeight.points]
  );

  const fuelBars = useMemo(
    () =>
      fitness.dailyFuelSeries.slice(-10).map((d) => ({
        label: d.label,
        value: fuelMetric === 'protein' ? d.proteinG : d.calories,
      })),
    [fitness.dailyFuelSeries, fuelMetric]
  );

  const weightDelta = fitness.weeklyWeightDeltaKg;

  return (
    <View style={styles.container}>
      <Card surface="hero" domain="fitness" style={styles.cardGap}>
        <View style={styles.kpiRow}>
          <View style={styles.kpiBox}>
            <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>7d Rolling Weight</Text>
            <Text style={[styles.kpiVal, { color: tokens.foreground }]}>
              {fitness.latestRollingAvgKg !== null
                ? `${fitness.latestRollingAvgKg.toFixed(1)} kg`
                : '—'}
            </Text>
            <Text style={[styles.kpiSub, { color: tokens.mutedForeground }]}>
              {weightDelta !== null
                ? `${weightDelta >= 0 ? '+' : ''}${weightDelta.toFixed(2)} kg / wk`
                : 'Log weigh-ins'}
            </Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>Workouts</Text>
            <Text style={[styles.kpiVal, { color: tokens.warning }]}>{fitness.workoutCount}</Text>
            <Text style={[styles.kpiSub, { color: tokens.mutedForeground }]}>
              {fitness.totalWorkoutMinutes} min · {Math.round(fitness.totalVolumeKg)} kg
            </Text>
          </View>
        </View>

        <ProgressBar
          label={`Protein Adherence (${Math.round(fitness.avgProteinG)}g / ${fitness.proteinTargetG}g)`}
          progress={fitness.proteinAdherencePct}
          tone="success"
          showPercentage
        />
        <ProgressBar
          label={`Calorie Adherence (${Math.round(fitness.avgCalories)} / ${fitness.calorieTarget} kcal)`}
          progress={fitness.calorieAdherencePct}
          tone="warning"
          showPercentage
        />
      </Card>

      <Card surface="card" domain="fitness" style={styles.cardGap}>
        <SectionHeader
          title="7-Day Rolling Weight Trend"
          subtitle="Smoothed body-weight trajectory (kg)"
        />
        <SvgLineChart
          data={weightSeries}
          lineColor={tokens.warning}
          formatValue={(v) => `${v.toFixed(1)}kg`}
          emptyLabel="Log at least 2 weigh-ins to plot rolling weight"
        />
      </Card>

      <Card surface="card" domain="fitness" style={styles.cardGap}>
        <SectionHeader
          title="Daily Fuel Adherence"
          subtitle={
            fuelMetric === 'protein'
              ? `Daily protein (g) vs ${fitness.proteinTargetG}g target`
              : `Daily calories (kcal) vs ${fitness.calorieTarget} target`
          }
        />
        <View style={styles.chipRow}>
          <Chip
            label="Protein (g)"
            selected={fuelMetric === 'protein'}
            onPress={() => setFuelMetric('protein')}
          />
          <Chip
            label="Calories (kcal)"
            selected={fuelMetric === 'calories'}
            onPress={() => setFuelMetric('calories')}
          />
        </View>
        <SvgBarChart
          data={fuelBars}
          barColor={fuelMetric === 'protein' ? tokens.success : tokens.warning}
          targetValue={fuelMetric === 'protein' ? fitness.proteinTargetG : fitness.calorieTarget}
          formatValue={(v) => (fuelMetric === 'protein' ? `${Math.round(v)}g` : `${Math.round(v)}`)}
          emptyLabel="Log meals to visualize daily adherence"
        />
      </Card>

      <Card surface="card" domain="fitness" style={styles.cardGap}>
        <SectionHeader
          title="Workout Mix & Supplement ROI"
          subtitle={`Junk-free streak: ${fitness.junkFreeStreakDays}d · Avg steps: ${Math.round(fitness.avgSteps)}`}
        />
        {fitness.workoutTypeBreakdown.length > 0 ? (
          <View style={styles.chipRow}>
            {fitness.workoutTypeBreakdown.map((w) => (
              <Chip
                key={w.type}
                label={w.type}
                badge={`${w.count}×`}
                icon={<Dumbbell size={12} color={tokens.warning} />}
              />
            ))}
          </View>
        ) : (
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            No workouts logged in this period.
          </Text>
        )}

        <View style={[styles.suppBox, { borderColor: tokens.border, backgroundColor: tokens.background }]}>
          <View style={styles.rowCenter}>
            <Pill size={15} color={tokens.info} />
            <Text style={[styles.suppTitle, { color: tokens.foreground }]}>
              Supplement Stack ({fitness.supplementRoi.items.length} active)
            </Text>
          </View>
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            Est. monthly spend: {formatInr(fitness.supplementRoi.totalMonthlySpendInr)} · Low stock:{' '}
            {fitness.supplementRoi.lowStockItems.length}
          </Text>
          {fitness.supplementRoi.items.slice(0, 3).map((item) => (
            <View key={item.supplement.id} style={styles.suppRow}>
              <Text style={[styles.suppName, { color: tokens.foreground }]} numberOfLines={1}>
                {item.supplement.name}
              </Text>
              <Text style={[styles.kpiSub, { color: tokens.mutedForeground }]}>
                {Math.round(item.adherence30dPct)}% adh · {formatInr(item.costPerServingInr)}/srv ·{' '}
                {item.roiStatus.toUpperCase()}
              </Text>
            </View>
          ))}
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  cardGap: { gap: SPACING.md },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiBox: { flex: 1, gap: 2 },
  kpiLabel: { fontSize: 11, fontWeight: '600' },
  kpiVal: { fontSize: 21, fontWeight: '800', letterSpacing: -0.4 },
  kpiSub: { fontSize: 11 },
  meta: { fontSize: 12, lineHeight: 17 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  suppBox: { borderWidth: 1, borderRadius: RADII.lg, padding: 12, gap: 6 },
  suppTitle: { fontSize: 13, fontWeight: '700' },
  suppRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  suppName: { flex: 1, fontSize: 12, fontWeight: '600' },
});
