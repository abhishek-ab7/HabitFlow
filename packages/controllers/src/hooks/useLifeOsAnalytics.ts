import { useMemo } from 'react';
import {
  computeLifeOsAnalytics,
  type AnalyticsRangeKey,
  type LifeOsAnalyticsSnapshot,
} from '@habitflow/core';
import { useFinanceStore } from '../stores/finance-store';
import { useFitnessStore } from '../stores/fitness-store';
import { useGoalStore } from '../stores/goal-store';
import { useHabitStore } from '../stores/habit-store';
import { useMoodStore } from '../stores/mood-store';
import { useTaskStore } from '../stores/task-store';
import { useUserSettingsStore } from '../stores/user-settings-store';

export function useLifeOsAnalytics(
  range: AnalyticsRangeKey = '30d',
  referenceDate?: Date,
  financeVisible = true
): LifeOsAnalyticsSnapshot {
  const settings = useUserSettingsStore((s) => s.settings);
  const habits = useHabitStore((s) => s.habits);
  const completions = useHabitStore((s) => s.completions);
  const goals = useGoalStore((s) => s.goals);
  const milestones = useGoalStore((s) => s.milestones);
  const tasks = useTaskStore((s) => s.tasks);
  const moodLogs = useMoodStore((s) => s.moodLogs);

  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const transactions = useFinanceStore((s) => s.transactions);
  const budgets = useFinanceStore((s) => s.budgets);
  const commitments = useFinanceStore((s) => s.monthlyCommitments);
  const debtRecords = useFinanceStore((s) => s.debtRecords);
  const debtInstallments = useFinanceStore((s) => s.debtInstallments);
  const emiTrackers = useFinanceStore((s) => s.emiTrackers);
  const sipPlans = useFinanceStore((s) => s.financeSipPlans);
  const recurringBills = useFinanceStore((s) => s.financeRecurringBills);
  const creditCardStatements = useFinanceStore((s) => s.creditCardStatements);

  const fitnessProfile = useFitnessStore((s) => s.profile);
  const fitnessDailyLogs = useFitnessStore((s) => s.dailyLogs);
  const mealLogs = useFitnessStore((s) => s.mealLogs);
  const workoutSessions = useFitnessStore((s) => s.workoutSessions);
  const supplementInventory = useFitnessStore((s) => s.supplementInventory);
  const supplementLogs = useFitnessStore((s) => s.supplementLogs);

  return useMemo(
    () =>
      computeLifeOsAnalytics({
        range,
        referenceDate,
        settings: financeVisible ? settings : { ...settings, showFinance: false } as NonNullable<typeof settings>,
        habits,
        completions,
        goals,
        milestones,
        tasks,
        moodLogs,
        accounts,
        categories,
        transactions,
        budgets,
        commitments,
        debtRecords,
        debtInstallments,
        emiTrackers,
        sipPlans,
        recurringBills,
        creditCardStatements,
        fitnessProfile,
        dailyLogs: fitnessDailyLogs,
        mealLogs,
        workoutSessions,
        supplementInventory,
        supplementLogs,
      }),
    [
      range,
      referenceDate,
      settings,
      financeVisible,
      habits,
      completions,
      goals,
      milestones,
      tasks,
      moodLogs,
      accounts,
      categories,
      transactions,
      budgets,
      commitments,
      debtRecords,
      debtInstallments,
      emiTrackers,
      sipPlans,
      recurringBills,
      creditCardStatements,
      fitnessProfile,
      fitnessDailyLogs,
      mealLogs,
      workoutSessions,
      supplementInventory,
      supplementLogs,
    ]
  );
}
