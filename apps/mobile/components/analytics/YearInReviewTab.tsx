import React, { useMemo } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { Award, Dumbbell, Share2, Sparkles, Wallet } from 'lucide-react-native';
import { compute2026Stats, type LifeOsAnalyticsSnapshot } from '@habitflow/core';
import { useGoalStore, useHabitStore, useTaskStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, SectionHeader } from '../ui';
import { formatInr } from '../finance/finance-format';

export interface YearInReviewTabProps {
  snapshot: LifeOsAnalyticsSnapshot;
}

export function YearInReviewTab({ snapshot }: YearInReviewTabProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const habits = useHabitStore((s) => s.habits);
  const completions = useHabitStore((s) => s.completions);
  const goals = useGoalStore((s) => s.goals);
  const tasks = useTaskStore((s) => s.tasks);

  const stats = useMemo(
    () => compute2026Stats({ habits, completions, goals, tasks }),
    [habits, completions, goals, tasks]
  );

  const { finance, fitness } = snapshot;

  const handleShare = async () => {
    const lines = [
      '✨ My 2026 HabitFlow Year in Review ✨',
      `Life OS Score: ${Math.round(snapshot.lifeOsScore)}/100`,
      `• Habit Check-ins: ${stats.totalCompletions} (Best Streak: ${stats.bestStreak}d)`,
      `• Top Category: ${stats.topCategory} (${stats.topCategoryCount} logs)`,
      `• Milestones Completed: ${stats.totalMilestonesCompleted} (${stats.completedTasks} tasks, ${stats.completedGoals} goals)`,
    ];
    if (finance.enabled) {
      lines.push(
        `• Savings Rate: ${Math.round(finance.savingsRatePct)}% · Invested: ${formatInr(finance.totalInvestment)} · Net Worth: ${formatInr(finance.netWorth.netWorth)}`
      );
    }
    if (fitness.enabled) {
      lines.push(
        `• Workouts: ${fitness.workoutCount} · Volume: ${Math.round(fitness.totalVolumeKg)} kg · Avg Protein: ${Math.round(fitness.avgProteinG)}g/d`
      );
    }
    await Share.share({ message: lines.join('\n') }).catch(() => undefined);
  };

  return (
    <View style={styles.container}>
      <Card surface="hero" domain="analytics" style={styles.cardGap}>
        <View style={styles.heroRow}>
          <View style={[styles.badge, { backgroundColor: tokens.primary }]}>
            <Sparkles size={20} color={tokens.primaryForeground} />
          </View>
          <View style={styles.flexOne}>
            <Text style={[styles.heroTitle, { color: tokens.foreground }]}>
              2026 Year in Review
            </Text>
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
              Your annual milestones across Habits, Finance & Fitness
            </Text>
          </View>
        </View>

        <View style={styles.statGrid}>
          <View style={[styles.statBox, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
            <Text style={[styles.statVal, { color: tokens.primary }]}>
              {stats.totalMilestonesCompleted}
            </Text>
            <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>Total Milestones</Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
            <Text style={[styles.statVal, { color: tokens.warning }]}>{stats.bestStreak}d</Text>
            <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>Longest Streak</Text>
          </View>
        </View>

        <Button
          label="Share 2026 Summary Card"
          onPress={() => {
            void handleShare();
          }}
          leftIcon={<Share2 size={15} color={tokens.primaryForeground} />}
          fullWidth
        />
      </Card>

      <Card surface="card" domain="habits" style={styles.cardGap}>
        <SectionHeader
          title="Habits & Productivity"
          subtitle={`Top category: ${stats.topCategory} (${stats.topCategoryCount})`}
          action={<Award size={18} color={tokens.success} />}
        />
        <View style={styles.rowGrid}>
          <View style={styles.metricCell}>
            <Text style={[styles.metricVal, { color: tokens.foreground }]}>
              {stats.totalCompletions}
            </Text>
            <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>Check-ins</Text>
          </View>
          <View style={styles.metricCell}>
            <Text style={[styles.metricVal, { color: tokens.foreground }]}>
              {stats.completedTasks}
            </Text>
            <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>Tasks Done</Text>
          </View>
          <View style={styles.metricCell}>
            <Text style={[styles.metricVal, { color: tokens.foreground }]}>
              {stats.completedGoals}
            </Text>
            <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>Goals Hit</Text>
          </View>
        </View>
      </Card>

      {finance.enabled ? (
        <Card surface="card" domain="finance" style={styles.cardGap}>
          <SectionHeader
            title="Finance Milestones"
            subtitle={`Net Worth: ${formatInr(finance.netWorth.netWorth)}`}
            action={<Wallet size={18} color={tokens.info} />}
          />
          <View style={styles.rowGrid}>
            <View style={styles.metricCell}>
              <Text style={[styles.metricVal, { color: tokens.success }]}>
                {Math.round(finance.savingsRatePct)}%
              </Text>
              <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>Savings Rate</Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={[styles.metricVal, { color: tokens.primary }]}>
                {formatInr(finance.totalInvestment)}
              </Text>
              <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>Invested</Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={[styles.metricVal, { color: tokens.foreground }]}>
                {formatInr(finance.totalIncome)}
              </Text>
              <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>Income</Text>
            </View>
          </View>
        </Card>
      ) : null}

      {fitness.enabled ? (
        <Card surface="card" domain="fitness" style={styles.cardGap}>
          <SectionHeader
            title="Fitness Milestones"
            subtitle={`Junk-free streak: ${fitness.junkFreeStreakDays}d`}
            action={<Dumbbell size={18} color={tokens.warning} />}
          />
          <View style={styles.rowGrid}>
            <View style={styles.metricCell}>
              <Text style={[styles.metricVal, { color: tokens.warning }]}>
                {fitness.workoutCount}
              </Text>
              <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>Workouts</Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={[styles.metricVal, { color: tokens.foreground }]}>
                {Math.round(fitness.totalVolumeKg)} kg
              </Text>
              <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>Volume</Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={[styles.metricVal, { color: tokens.success }]}>
                {Math.round(fitness.avgProteinG)}g
              </Text>
              <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>Avg Protein</Text>
            </View>
          </View>
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  cardGap: { gap: SPACING.md },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: {
    width: 44,
    height: 44,
    borderRadius: RADII.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexOne: { flex: 1, gap: 2 },
  heroTitle: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  meta: { fontSize: 12, lineHeight: 17 },
  statGrid: { flexDirection: 'row', gap: 10 },
  statBox: { flex: 1, borderWidth: 1, borderRadius: RADII.lg, padding: 12, alignItems: 'center', gap: 2 },
  statVal: { fontSize: 26, fontWeight: '900' },
  statLabel: { fontSize: 11, fontWeight: '600' },
  rowGrid: { flexDirection: 'row', gap: 8 },
  metricCell: { flex: 1, gap: 2 },
  metricVal: { fontSize: 16, fontWeight: '800' },
  metricLabel: { fontSize: 11 },
});
