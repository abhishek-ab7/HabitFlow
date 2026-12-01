import { useCallback, useMemo } from 'react';
import { getIstIsoDate, getIstMonthKey } from '@habitflow/core';
import { usePlatform } from '../platform-context';
import { useFinanceStore } from '../stores/finance-store';
import { useFitnessStore } from '../stores/fitness-store';
import { useGoalStore } from '../stores/goal-store';
import { useHabitStore } from '../stores/habit-store';
import { useMoodStore } from '../stores/mood-store';
import { useSyncStatusStore } from '../stores/sync-status-store';
import { useTaskStore } from '../stores/task-store';
import { useUserSettingsStore } from '../stores/user-settings-store';

export function useDashboardViewModel(todayIso = getIstIsoDate()) {
  const { triggerSync, sensory } = usePlatform();

  const settings = useUserSettingsStore((s) => s.settings);
  const getModuleVisibility = useUserSettingsStore((s) => s.getModuleVisibility);
  const habits = useHabitStore((s) => s.habits);
  const completions = useHabitStore((s) => s.completions);
  const getTodayProgress = useHabitStore((s) => s.getTodayProgress);

  const tasks = useTaskStore((s) => s.tasks);
  const goals = useGoalStore((s) => s.goals);
  const milestones = useGoalStore((s) => s.milestones);
  const moodLogs = useMoodStore((s) => s.moodLogs);

  const financeTx = useFinanceStore((s) => s.transactions);
  const getSafeToSpend = useFinanceStore((s) => s.getSafeToSpend);

  const mealLogs = useFitnessStore((s) => s.mealLogs);
  const dailyLogs = useFitnessStore((s) => s.dailyLogs);
  const getDailyFuelSummary = useFitnessStore((s) => s.getDailyFuelSummary);

  const syncStatus = useSyncStatusStore((s) => s.status);
  const isSyncing = useSyncStatusStore((s) => s.isSyncing);
  const pendingSyncCount = useSyncStatusStore((s) => s.pendingCount);
  const lastSyncedAt = useSyncStatusStore((s) => s.lastSyncedAt);

  const modules = useMemo(() => getModuleVisibility(), [settings, getModuleVisibility]);

  const todayHabits = useMemo(() => getTodayProgress(todayIso), [habits, completions, todayIso, getTodayProgress]);

  const taskSummary = useMemo(() => {
    const active = tasks.filter((t) => t.status !== 'archived');
    const open = active.filter((t) => t.status !== 'done');
    const dueToday = open.filter((t) => t.due_date?.slice(0, 10) === todayIso);
    const overdue = open.filter((t) => Boolean(t.due_date) && t.due_date!.slice(0, 10) < todayIso);
    return {
      totalActive: active.length,
      openCount: open.length,
      dueTodayCount: dueToday.length,
      overdueCount: overdue.length,
    };
  }, [tasks, todayIso]);

  const focusGoals = useMemo(
    () => goals.filter((g) => !g.archived && g.isFocus),
    [goals]
  );

  const todayMood = useMemo(
    () => moodLogs.find((m) => m.date === todayIso) ?? null,
    [moodLogs, todayIso]
  );

  const monthKey = todayIso.slice(0, 7) || getIstMonthKey();
  const safeToSpend = useMemo(
    () => (modules.showFinance ? getSafeToSpend(monthKey, todayIso) : null),
    [modules.showFinance, financeTx, monthKey, todayIso, getSafeToSpend]
  );

  const dailyFuel = useMemo(
    () => (modules.showFitness ? getDailyFuelSummary(todayIso) : null),
    [modules.showFitness, mealLogs, dailyLogs, todayIso, getDailyFuelSummary]
  );

  const refreshAll = useCallback(async () => {
    sensory.trigger('tap');
    await triggerSync();
  }, [sensory, triggerSync]);

  return {
    todayIso,
    modules,
    settings,
    todayHabits,
    taskSummary,
    focusGoals,
    milestonesCount: milestones.length,
    todayMood,
    safeToSpend,
    dailyFuel,
    sync: {
      status: syncStatus,
      isSyncing,
      pendingCount: pendingSyncCount,
      lastSyncedAt,
    },
    refreshAll,
  };
}
