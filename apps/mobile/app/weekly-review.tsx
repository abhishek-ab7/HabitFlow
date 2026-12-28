import { useFinanceAccess } from '../components/security/BiometricFinanceGate';
import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { CheckCircle2, RefreshCw, Sparkles, WifiOff } from 'lucide-react-native';
import type { WeeklyReviewDigestInput, WeeklyReviewOutput, WeeklyReviewProposal } from '@habitflow/ai-contracts';
import {
  buildLast7Days,
  calculateDebtSummary,
  computeFourTruthsSummary,
  computeWeeklyHabitStats,
  getIstIsoDate,
  getIstMonthKey,
} from '@habitflow/core';
import {
  useFinanceStore,
  useFitnessStore,
  useHabitStore,
  useMoodStore,
  usePlatform,
  useTaskStore,
} from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../theme/ThemeProvider';
import { AmbientCanvas, Button, Card, ProgressBar, ScreenHeader, SectionHeader } from '../components/ui';
import { formatInr } from '../components/finance/finance-format';

function buildOfflineFallback(
  weeklyRate: number,
  safeDaily: number,
  workouts7d: number,
  junkSpend14d: number
): WeeklyReviewOutput {
  const headline =
    weeklyRate < 60
      ? 'Habit consistency dipped — lower the daily friction floor'
      : workouts7d < 3
        ? 'Solid habit base, but training cadence needs protection'
        : 'Strong weekly rhythm — lock in next week’s top priorities';
  return {
    rootCause: {
      headline,
      explanation: `Offline synthesis: ${weeklyRate}% 7-day habit completion, ${workouts7d} workouts logged, ${formatInr(safeDaily)}/day safe-to-spend, and ${formatInr(junkSpend14d)} junk spend over 14 days.`,
      primaryDomain: weeklyRate < 60 ? 'habit' : workouts7d < 3 ? 'fitness' : 'cross_domain',
    },
    proposals: [],
    source: 'deterministic',
  };
}

export default function WeeklyReviewScreen(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { api, notifier } = usePlatform();

  const { habits, completions, editHabit } = useHabitStore();
  const { tasks, editTask } = useTaskStore();
  const moodLogs = useMoodStore((s) => s.moodLogs);
  const {
    categories: financeCategories,
    transactions: financeTransactions,
    debtRecords: financeDebtRecords,
    getMonthlySummary,
    getNetWorthSummary,
    updateCategory,
  } = useFinanceStore();
  const {
    dailyLogs: fitnessDailyLogs,
    mealLogs: fitnessMealLogs,
    workoutSessions: fitnessWorkoutSessions,
    supplementInventory: fitnessSupplements,
    supplementLogs: fitnessSupplementLogs,
  } = useFitnessStore();

  const [aiReview, setAiReview] = useState<WeeklyReviewOutput | null>(null);
  const { canViewDetails } = useFinanceAccess();
  const [loadingAi, setLoadingAi] = useState(false);
  const [offlineNote, setOfflineNote] = useState<string | null>(null);
  const [appliedIds, setAppliedIds] = useState<Record<string, boolean>>({});

  const todayIso = useMemo(() => getIstIsoDate(), []);
  const monthKey = useMemo(() => getIstMonthKey(), []);
  const last7Days = useMemo(() => buildLast7Days(), []);
  const habitStats = useMemo(
    () => computeWeeklyHabitStats({ habits, completions, last7Days }),
    [habits, completions, last7Days]
  );
  const monthlySummary = useMemo(
    () => getMonthlySummary(monthKey, todayIso),
    [getMonthlySummary, monthKey, todayIso]
  );
  const netWorth = useMemo(() => getNetWorthSummary(), [getNetWorthSummary]);
  const debtSummary = useMemo(() => calculateDebtSummary(financeDebtRecords), [financeDebtRecords]);

  const truths = useMemo(
    () =>
      computeFourTruthsSummary({
        todayIso,
        monthlySummary,
        netWorth,
        debtSummary,
        financeDebtRecords,
        financeTransactions,
        financeCategories,
        fitnessDailyLogs,
        fitnessMealLogs,
        fitnessWorkoutSessions,
        fitnessSupplements,
        fitnessSupplementLogs,
        habits,
        completions,
        moodLogs,
      }),
    [
      todayIso, monthlySummary, netWorth, debtSummary, financeDebtRecords,
      financeTransactions, financeCategories, fitnessDailyLogs, fitnessMealLogs,
      fitnessWorkoutSessions, fitnessSupplements, fitnessSupplementLogs, habits, completions, moodLogs,
    ]
  );

  const handleGenerateAi = useCallback(async () => {
    setLoadingAi(true);
    setOfflineNote(null);
    const payload: WeeklyReviewDigestInput = {
      todayIso,
      weeklyCompletionRate: habitStats.weeklyCompletionRate,
      bestHabitName: habitStats.bestHabit?.habit.name ?? null,
      bestHabitRate: habitStats.bestHabit?.rate ?? null,
      safeToSpendMonthly: truths.truth1Finance.safeToSpendMonthly,
      safeToSpendDaily: truths.truth1Finance.safeToSpendDaily,
      junkSpend14dInr: truths.truth3JunkTrigger.junkSpend14dInr,
      emptyKcal14d: truths.truth3JunkTrigger.emptyKcal14d,
      topTriggerLabel: truths.truth3JunkTrigger.topTriggerLabel,
      triggerMultiplier: truths.truth3JunkTrigger.triggerMultiplier,
      workouts7dCount: truths.truth2BodyWorkouts.workouts7dCount,
      avgSteps7d: truths.truth2BodyWorkouts.avgSteps7d,
      catalog: {
        habits: habits.filter((h) => !h.archived).slice(0, 20).map((h) => ({
          id: h.id, name: h.name, targetDaysPerWeek: h.targetDaysPerWeek,
        })),
        categories: financeCategories.slice(0, 20).map((c) => ({
          id: c.id, name: c.name, slug: c.slug, monthlyBudgetLimit: c.monthlyBudgetLimit,
        })),
        tasks: tasks.filter((t) => t.status === 'todo' || t.status === 'in_progress').slice(0, 12).map((t) => ({
          id: t.id, title: t.title, priority: t.priority,
        })),
      },
    };
    try {
      setAiReview(await api.weeklyReview(payload));
    } catch {
      setOfflineNote('AI coach unavailable offline — showing local deterministic diagnosis.');
      setAiReview(
        buildOfflineFallback(
          habitStats.weeklyCompletionRate,
          truths.truth1Finance.safeToSpendDaily,
          truths.truth2BodyWorkouts.workouts7dCount,
          truths.truth3JunkTrigger.junkSpend14dInr
        )
      );
    } finally {
      setLoadingAi(false);
    }
  }, [api, todayIso, habitStats, truths, habits, financeCategories, tasks]);

  const handleApplyProposal = async (proposal: WeeklyReviewProposal) => {
    if (!canViewDetails && proposal.domain === "finance") return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    if (proposal.domain === 'habit' && proposal.payload.targetDaysPerWeek) {
      await editHabit(proposal.habitId, { targetDaysPerWeek: proposal.payload.targetDaysPerWeek });
    } else if (proposal.domain === 'finance' && proposal.payload.categoryId && proposal.payload.suggestedLimitINR) {
      await updateCategory(proposal.payload.categoryId, { monthlyBudgetLimit: proposal.payload.suggestedLimitINR });
    } else if (proposal.domain === 'task') {
      await Promise.all(
        proposal.payload.taskIds.map((id) => editTask(id, { priority: 'high', isUrgent: true, isImportant: true }))
      );
    }
    setAppliedIds((prev) => ({ ...prev, [proposal.id]: true }));
    notifier.success('Weekly adjustment applied');
  };

  return (
    <AmbientCanvas domain="analytics">
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScreenHeader
          title="Sunday Weekly Reset"
          domain="analytics"
          subtitle={`7-day Life OS review · ${todayIso}`}
          showBack
        />
        <ScrollView contentContainerStyle={styles.content}>
          <Card surface="hero" domain="habits" style={styles.cardGap}>
          <SectionHeader
            title="Weekly Habit Pulse"
            subtitle={
              habitStats.bestHabit
                ? `Top habit: ${habitStats.bestHabit.habit.name} (${habitStats.bestHabit.rate}%)`
                : 'Complete habits this week to highlight your anchor habit'
            }
          />
          <ProgressBar label="7-Day Completion Rate" progress={habitStats.weeklyCompletionRate} tone="success" showPercentage />
        </Card>

        {canViewDetails && <Card surface="card" domain="finance" style={styles.cardGap}>
          <SectionHeader title="Truth 1 · Finance & Runway" subtitle={`${truths.truth1Finance.remainingDays} days left this month`} />
          <View style={styles.kpiRow}>
            <View style={styles.kpiBox}>
              <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>Safe-Spend / d</Text>
              <Text style={[styles.kpiVal, { color: tokens.info }]}>{formatInr(truths.truth1Finance.safeToSpendDaily)}</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>Card Float</Text>
              <Text style={[styles.kpiVal, { color: tokens.destructive }]}>{formatInr(truths.truth1Finance.ccFloatInr)}</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>Debt Repaid</Text>
              <Text style={[styles.kpiVal, { color: tokens.success }]}>{truths.truth1Finance.debtRepayProgressPct}%</Text>
            </View>
          </View>
        </Card>}

        <Card surface="card" domain="fitness" style={styles.cardGap}>
          <SectionHeader title="Truth 2 · Body & Workouts" subtitle="7-day rolling weight, workouts & steps" />
          <View style={styles.kpiRow}>
            <View style={styles.kpiBox}>
              <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>Rolling Weight</Text>
              <Text style={[styles.kpiVal, { color: tokens.foreground }]}>
                {truths.truth2BodyWorkouts.latestRollingWeightKg !== null
                  ? `${truths.truth2BodyWorkouts.latestRollingWeightKg.toFixed(1)} kg`
                  : '—'}
              </Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>Workouts (7d)</Text>
              <Text style={[styles.kpiVal, { color: tokens.warning }]}>{truths.truth2BodyWorkouts.workouts7dCount}</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>Avg Steps</Text>
              <Text style={[styles.kpiVal, { color: tokens.foreground }]}>{truths.truth2BodyWorkouts.avgSteps7d}</Text>
            </View>
          </View>
        </Card>

        {canViewDetails && <Card surface="card" domain="analytics" style={styles.cardGap}>
          <SectionHeader
            title="Truth 3 · Junk & Trigger Audit"
            subtitle={truths.truth3JunkTrigger.topTriggerLabel ? `Top trigger: ${truths.truth3JunkTrigger.topTriggerLabel}` : 'No dominant spend trigger detected'}
          />
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            14d junk spend: {formatInr(truths.truth3JunkTrigger.junkSpend14dInr)} · Empty calories:{' '}
            {Math.round(truths.truth3JunkTrigger.emptyKcal14d)} kcal · 30d fat-loss drag:{' '}
            {truths.truth3JunkTrigger.fatLossDragKg30d.toFixed(2)} kg
          </Text>
        </Card>}

        {canViewDetails && <Card surface="hero" domain="ai" style={styles.cardGap}>
          <SectionHeader
            title="AI Root-Cause & Proposals"
            subtitle="Generate personalized Sunday Reset recommendations"
            action={<Sparkles size={18} color={tokens.primary} />}
          />
          <Button
            label={aiReview ? 'Regenerate AI Diagnosis' : 'Generate AI Weekly Review'}
            loading={loadingAi}
            onPress={() => { void handleGenerateAi(); }}
            leftIcon={<RefreshCw size={15} color={tokens.primaryForeground} />}
            fullWidth
          />
          {offlineNote ? (
            <View style={[styles.offlineBanner, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
              <WifiOff size={14} color={tokens.warning} />
              <Text style={[styles.offlineText, { color: tokens.mutedForeground }]}>{offlineNote}</Text>
            </View>
          ) : null}
          {aiReview ? (
            <View style={styles.aiBox}>
              <Text style={[styles.aiHeadline, { color: tokens.foreground }]}>{aiReview.rootCause.headline}</Text>
              <Text style={[styles.meta, { color: tokens.mutedForeground }]}>{aiReview.rootCause.explanation}</Text>
              {aiReview.proposals.map((prop) => {
                const isApplied = Boolean(appliedIds[prop.id]);
                return (
                  <View key={prop.id} style={[styles.propCard, { borderColor: tokens.border, backgroundColor: tokens.background }]}>
                    <Text style={[styles.propTitle, { color: tokens.foreground }]}>{prop.title}</Text>
                    <Text style={[styles.meta, { color: tokens.mutedForeground }]}>{prop.rationale}</Text>
                    <Button
                      label={isApplied ? 'Applied' : 'Apply Adjustment'}
                      size="sm"
                      variant={isApplied ? 'secondary' : 'primary'}
                      disabled={isApplied}
                      leftIcon={isApplied ? <CheckCircle2 size={14} color={tokens.success} /> : undefined}
                      onPress={() => { void handleApplyProposal(prop); }}
                    />
                  </View>
                );
              })}
            </View>
          ) : null}
        </Card>}
      </ScrollView>
      </SafeAreaView>
    </AmbientCanvas>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: SPACING.pagePadding, paddingBottom: 60, gap: SPACING.md },
  cardGap: { gap: SPACING.md },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiBox: { flex: 1, gap: 2 },
  kpiLabel: { fontSize: 11, fontWeight: '600' },
  kpiVal: { fontSize: 18, fontWeight: '800' },
  meta: { fontSize: 12, lineHeight: 18 },
  offlineBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: RADII.lg, padding: 10 },
  offlineText: { flex: 1, fontSize: 12 },
  aiBox: { gap: 10 },
  aiHeadline: { fontSize: 15, fontWeight: '800' },
  propCard: { borderWidth: 1, borderRadius: RADII.lg, padding: 12, gap: 8 },
  propTitle: { fontSize: 13, fontWeight: '700' },
});
