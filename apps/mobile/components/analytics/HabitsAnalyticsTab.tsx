import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Flame, Trophy } from 'lucide-react-native';
import { calculateHabitStats, type LifeOsAnalyticsSnapshot } from '@habitflow/core';
import { useHabitStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card, ProgressBar, SectionHeader } from '../ui';
import { SvgBarChart } from './SvgCharts';

export interface HabitsAnalyticsTabProps {
  snapshot: LifeOsAnalyticsSnapshot;
}

export function HabitsAnalyticsTab({ snapshot }: HabitsAnalyticsTabProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { habits: slice } = snapshot;
  const habits = useHabitStore((s) => s.habits);
  const completions = useHabitStore((s) => s.completions);

  const heatmap30 = useMemo(() => slice.heatmapData.slice(-30), [slice.heatmapData]);

  const categoryBars = useMemo(
    () =>
      slice.categoryBreakdown.map((item) => ({
        label: item.category.slice(0, 5),
        value: Math.round(item.completionRate),
      })),
    [slice.categoryBreakdown]
  );

  const topStreaks = useMemo(() => {
    return habits
      .filter((h) => !h.archived)
      .map((habit) => ({
        habit,
        stats: calculateHabitStats(habit, completions),
      }))
      .sort((a, b) => b.stats.currentStreak - a.stats.currentStreak || b.stats.bestStreak - a.stats.bestStreak)
      .slice(0, 5);
  }, [habits, completions]);

  const heatColor = (level: 0 | 1 | 2 | 3 | 4): string => {
    if (level === 0) return tokens.muted;
    if (level === 1) return `${tokens.success}44`;
    if (level === 2) return `${tokens.success}77`;
    if (level === 3) return `${tokens.success}BB`;
    return tokens.success;
  };

  const delta = Math.round(slice.completionRateDeltaPct);

  return (
    <View style={styles.container}>
      <Card surface="hero" domain="habits" style={styles.cardGap}>
        <View style={styles.kpiRow}>
          <View style={styles.kpiBox}>
            <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>Consistency</Text>
            <Text style={[styles.kpiVal, { color: tokens.success }]}>
              {Math.round(slice.completionRatePct)}%
            </Text>
            <Text style={[styles.kpiSub, { color: tokens.mutedForeground }]}>
              {delta >= 0 ? `+${delta}%` : `${delta}%`} vs prev
            </Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>Best Active</Text>
            <Text style={[styles.kpiVal, { color: tokens.warning }]}>
              {slice.currentBestActiveStreak}d
            </Text>
            <Text style={[styles.kpiSub, { color: tokens.mutedForeground }]}>
              All-time: {slice.allTimeBestStreak}d
            </Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>Check-ins</Text>
            <Text style={[styles.kpiVal, { color: tokens.foreground }]}>
              {slice.periodCompletions}
            </Text>
            <Text style={[styles.kpiSub, { color: tokens.mutedForeground }]}>
              {slice.activeHabitsCount} active
            </Text>
          </View>
        </View>
        <ProgressBar
          label="Habits Pillar Score"
          progress={slice.score}
          tone="success"
          showPercentage
        />
      </Card>

      <Card surface="card" domain="habits" style={styles.cardGap}>
        <SectionHeader
          title="30-Day Activity Heatmap"
          subtitle="Daily habit check-in intensity across the last 30 days"
        />
        {heatmap30.length === 0 ? (
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            Complete habits to light up your 30-day heatmap.
          </Text>
        ) : (
          <View style={styles.heatWrap}>
            <View style={styles.heatGrid}>
              {heatmap30.map((cell) => (
                <View
                  key={cell.date}
                  style={[
                    styles.heatCell,
                    { backgroundColor: heatColor(cell.level), borderColor: tokens.border },
                  ]}
                />
              ))}
            </View>
            <View style={styles.heatLegend}>
              <Text style={[styles.legendText, { color: tokens.mutedForeground }]}>Less</Text>
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <View
                  key={lvl}
                  style={[styles.legendSwatch, { backgroundColor: heatColor(lvl) }]}
                />
              ))}
              <Text style={[styles.legendText, { color: tokens.mutedForeground }]}>More</Text>
            </View>
          </View>
        )}
      </Card>

      <Card surface="card" domain="habits" style={styles.cardGap}>
        <SectionHeader
          title="Category Consistency (%)"
          subtitle="Completion rate by habit category"
        />
        <SvgBarChart
          data={categoryBars}
          barColor={tokens.success}
          targetValue={80}
          formatValue={(v) => `${Math.round(v)}%`}
          emptyLabel="Add habits to see category breakdown"
        />
      </Card>

      <Card surface="card" domain="habits" style={styles.cardGap}>
        <SectionHeader
          title="Top Habit Streaks"
          subtitle={`${slice.completedTasksCount} tasks done · ${slice.onTrackGoalsCount}/${slice.activeGoalsCount} goals on track`}
        />
        {topStreaks.length === 0 ? (
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            No active habits yet.
          </Text>
        ) : (
          topStreaks.map(({ habit, stats }, idx) => (
            <View
              key={habit.id}
              style={[
                styles.streakRow,
                idx > 0 ? { borderTopWidth: 1, borderTopColor: tokens.border } : undefined,
              ]}
            >
              <View style={[styles.rankDot, { backgroundColor: tokens.muted }]}>
                {idx === 0 ? (
                  <Trophy size={13} color={tokens.warning} />
                ) : (
                  <Flame size={13} color={tokens.primary} />
                )}
              </View>
              <View style={styles.flexOne}>
                <Text style={[styles.habitName, { color: tokens.foreground }]} numberOfLines={1}>
                  {habit.name}
                </Text>
                <Text style={[styles.kpiSub, { color: tokens.mutedForeground }]}>
                  {Math.round(stats.completionRate)}% rate · Best {stats.bestStreak}d
                </Text>
              </View>
              <Text style={[styles.streakVal, { color: tokens.warning }]}>
                {stats.currentStreak}d
              </Text>
            </View>
          ))
        )}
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
  kpiVal: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  kpiSub: { fontSize: 11 },
  meta: { fontSize: 12, lineHeight: 17 },
  heatWrap: { gap: 10 },
  heatGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  heatCell: { width: '8.4%', aspectRatio: 1, borderRadius: 4, borderWidth: 0.5 },
  heatLegend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 5 },
  legendSwatch: { width: 11, height: 11, borderRadius: 3 },
  legendText: { fontSize: 10, fontWeight: '600' },
  streakRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 10 },
  rankDot: {
    width: 28,
    height: 28,
    borderRadius: RADII.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexOne: { flex: 1, gap: 2 },
  habitName: { fontSize: 13, fontWeight: '700' },
  streakVal: { fontSize: 15, fontWeight: '800' },
});
