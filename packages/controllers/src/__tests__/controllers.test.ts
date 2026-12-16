import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { KeyValueStorageAdapter } from '@habitflow/core';
import { createMemoryDatabaseAdapter } from '@habitflow/storage';
import {
  configureControllersRuntime,
  getControllersRuntime,
  POMODORO_DURATIONS,
  resetControllersRuntime,
  useFinanceStore,
  useFitnessStore,
  useGoalStore,
  useHabitStore,
  useMoodStore,
  usePomodoroStore,
  useSyncStatusStore,
  useTaskStore,
  useUserSettingsStore,
  type PomodoroCompleteInfo,
} from '../index';

function createMemoryKv(): KeyValueStorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

describe('@habitflow/controllers stores', () => {
  const userId = 'user-test-1';
  let onPomodoroComplete: ReturnType<typeof vi.fn<(info: PomodoroCompleteInfo) => void>>;
  let triggerSync: ReturnType<typeof vi.fn<(domain?: 'all' | 'finance' | 'fitness') => void>>;

  beforeEach(() => {
    const db = createMemoryDatabaseAdapter();
    const kv = createMemoryKv();
    onPomodoroComplete = vi.fn();
    triggerSync = vi.fn();

    resetControllersRuntime();
    configureControllersRuntime({
      db,
      kv,
      getUserId: () => userId,
      triggerSync,
      onPomodoroComplete,
    });

    useHabitStore.getState().resetStore();
    useTaskStore.getState().resetStore();
    useGoalStore.getState().resetStore();
    useMoodStore.getState().resetStore();
    useFinanceStore.getState().resetStore();
    useFitnessStore.getState().resetStore();
    usePomodoroStore.getState().resetStore();
    useUserSettingsStore.getState().resetStore();
    useSyncStatusStore.getState().resetSyncStatus();
  });

  it('useHabitStore manages habits, completions, rest/freeze/value/note, reorder, and selectors', async () => {
    const h1 = await useHabitStore.getState().createHabit({
      name: 'Morning Run',
      category: 'health',
      targetDaysPerWeek: 7,
      isQuantitative: true,
      targetValue: 5,
      unit: 'km',
    });
    const h2 = await useHabitStore.getState().createHabit({
      name: 'Read 20 Pages',
      category: 'learning',
      targetDaysPerWeek: 7,
    });

    await useHabitStore.getState().reorderHabits([h2.id, h1.id]);
    expect(useHabitStore.getState().habits.map((h) => h.id)).toEqual([h2.id, h1.id]);

    await useHabitStore.getState().toggleCompletion(h2.id, '2026-12-01');
    await useHabitStore.getState().setCompletionValue(h1.id, 6, '2026-12-01');
    await useHabitStore.getState().setCompletionNote(h1.id, 'Felt strong', '2026-12-01');

    const progress = useHabitStore.getState().getTodayProgress('2026-12-01');
    expect(progress.totalActive).toBe(2);
    expect(progress.completedCount).toBe(2);
    expect(progress.completionRate).toBe(100);

    await useHabitStore.getState().setRestDay(h2.id, '2026-12-01', 'Recovery');
    await useHabitStore.getState().freezeHabitDay(h1.id, '2026-12-02');
    expect(useHabitStore.getState().getTodayProgress('2026-12-01').restCount).toBe(1);

    const stats = useHabitStore.getState().getHabitStats(h1.id, new Date('2026-12-01T12:00:00Z'));
    expect(stats?.totalCompletions).toBe(1);

    await useHabitStore.getState().archiveHabit(h2.id);
    expect(useHabitStore.getState().habits.find((h) => h.id === h2.id)?.archived).toBe(true);

    // Reload from memory DB to confirm persistence
    useHabitStore.getState().resetStore();
    await useHabitStore.getState().loadHabits();
    expect(useHabitStore.getState().habits).toHaveLength(2);
    expect(useHabitStore.getState().completions).toHaveLength(3);
  });

  it('useTaskStore supports subtasks, toggle, filters, and recursive archive', async () => {
    const parent = await useTaskStore.getState().createTask({
      title: 'Ship Mobile App',
      priority: 'high',
      due_date: '2026-12-01',
    });
    const child = await useTaskStore.getState().createTask({
      title: 'Write controller tests',
      priority: 'medium',
      parentTaskId: parent.id,
      due_date: '2026-11-30',
    });

    expect(child.depth).toBe(1);
    expect(useTaskStore.getState().getSubtasks(parent.id)).toHaveLength(1);

    useTaskStore.getState().setFilters({ priority: 'high', due: 'today' });
    expect(useTaskStore.getState().getFilteredTasks('2026-12-01').map((t) => t.id)).toEqual([parent.id]);

    useTaskStore.getState().setFilters({ priority: 'all', due: 'overdue' });
    expect(useTaskStore.getState().getFilteredTasks('2026-12-01').map((t) => t.id)).toEqual([child.id]);

    await useTaskStore.getState().toggleTask(child.id);
    expect(useTaskStore.getState().tasks.find((t) => t.id === child.id)?.status).toBe('done');

    await useTaskStore.getState().archiveTask(parent.id);
    expect(useTaskStore.getState().tasks.every((t) => t.status === 'archived')).toBe(true);
  });

  it('useGoalStore manages goals, milestones, focus toggle, stats, and cascade delete', async () => {
    const goal = await useGoalStore.getState().createGoal({
      title: 'Run a Half Marathon',
      areaOfLife: 'health',
      priority: 'high',
      startDate: '2026-11-01',
      deadline: '2026-12-31',
      milestones: ['Run 10K', 'Run 15K'],
    });

    const milestones = useGoalStore.getState().getGoalMilestones(goal.id);
    expect(milestones).toHaveLength(2);

    await useGoalStore.getState().toggleMilestone(milestones[0].id);
    await useGoalStore.getState().toggleFocus(goal.id);

    const stats = useGoalStore.getState().getGoalStats(goal.id, new Date('2026-12-01T12:00:00Z'));
    expect(stats?.progress).toBe(50);
    expect(useGoalStore.getState().goals[0].isFocus).toBe(true);

    await useGoalStore.getState().deleteGoal(goal.id);
    expect(useGoalStore.getState().goals).toHaveLength(0);
    expect(useGoalStore.getState().milestones).toHaveLength(0);
  });

  it('useFinanceStore loads all 13 tables, persists CRUD, and computes monthly summary & safe-to-spend', async () => {
    const acc = await useFinanceStore.getState().createAccount({
      name: 'HDFC Savings',
      type: 'bank',
      balance: 50000,
      currency: 'INR',
      color: '#10b981',
      icon: 'Landmark',
      isDefault: true,
      archived: false,
    });
    const cat = await useFinanceStore.getState().createCategory({
      name: 'Food',
      slug: 'food',
      type: 'expense',
      icon: 'Utensils',
      color: '#f59e0b',
      monthlyBudgetLimit: 10000,
      subcategories: [],
      order: 0,
      isSystem: false,
      archived: false,
    });

    await useFinanceStore.getState().upsertBudget({
      monthKey: '2026-12',
      totalBudget: 30000,
      expectedIncome: 100000,
      currency: 'INR',
    });

    await useFinanceStore.getState().createTransaction({
      title: 'Swiggy Dinner',
      amount: 1200,
      type: 'expense',
      categoryId: cat.id,
      accountId: acc.id,
      date: '2026-12-01',
    });

    await useFinanceStore.getState().createRecurringBill({
      name: 'Fiber Internet',
      amount: 1000,
      cadence: 'monthly',
      dueDayOfMonth: 15,
      categoryId: cat.id,
      autoLog: false,
      isActive: true,
      color: '#3b82f6',
      icon: 'Wifi',
    });

    const summary = useFinanceStore.getState().getMonthlySummary('2026-12', '2026-12-01');
    expect(summary.totalSpent).toBe(1200);
    expect(summary.remainingUnpaidBills).toBe(1000);
    expect(summary.safeToSpendMonthly).toBe(27800);

    const safe = useFinanceStore.getState().getSafeToSpend('2026-12', '2026-12-01');
    expect(safe.safeToSpendMonthly).toBe(27800);
    expect(safe.safeToSpendDaily).toBeGreaterThan(0);

    // Reload all 13 tables from memory DB
    useFinanceStore.getState().resetStore();
    await useFinanceStore.getState().loadFinance();
    expect(useFinanceStore.getState().accounts).toHaveLength(1);
    expect(useFinanceStore.getState().transactions).toHaveLength(1);
    expect(useFinanceStore.getState().financeRecurringBills).toHaveLength(1);
  });

  it('useFitnessStore loads all 7 tables and computes daily fuel summary', async () => {
    await useFitnessStore.getState().upsertProfile({
      calorieTarget: 2200,
      proteinTargetG: 140,
      waterTargetMl: 3000,
      stepsTarget: 10000,
    });

    await useFitnessStore.getState().addWater(750, '2026-12-01');
    await useFitnessStore.getState().addSteps(4500, '2026-12-01');
    await useFitnessStore.getState().logMeal({
      date: '2026-12-01',
      name: 'Paneer Bowl',
      calories: 650,
      proteinG: 42,
      carbsG: 50,
      fatG: 22,
    });
    const supp = await useFitnessStore.getState().addSupplement({
      name: 'Whey Isolate',
      category: 'protein',
      totalServings: 30,
      costInr: 2400,
      proteinPerServingG: 25,
    });
    await useFitnessStore.getState().logSupplementTaken(supp.id, 1, '2026-12-01');

    const fuel = useFitnessStore.getState().getDailyFuelSummary('2026-12-01');
    expect(fuel.caloriesConsumed).toBe(650);
    expect(fuel.proteinConsumedG).toBe(42);
    expect(fuel.waterMl).toBe(750);
    expect(fuel.steps).toBe(4500);

    useFitnessStore.getState().resetStore();
    await useFitnessStore.getState().loadFitness();
    expect(useFitnessStore.getState().profile?.calorieTarget).toBe(2200);
    expect(useFitnessStore.getState().mealLogs).toHaveLength(1);
    expect(useFitnessStore.getState().supplementLogs).toHaveLength(1);
  });

  it('usePomodoroStore tracks wall-clock syncFromClock accuracy and invokes onPomodoroComplete', () => {
    const startMs = 1_700_000_000_000;
    usePomodoroStore.getState().startTimer('task-1', 'Deep Work', startMs);
    expect(usePomodoroStore.getState().isRunning).toBe(true);
    expect(usePomodoroStore.getState().endsAt).toBe(startMs + POMODORO_DURATIONS.focus * 1000);

    // Simulate app backgrounded for 10 minutes (600s)
    usePomodoroStore.getState().syncFromClock(startMs + 600_000);
    expect(usePomodoroStore.getState().timeLeft).toBe(POMODORO_DURATIONS.focus - 600);

    // Pause and verify remaining time is preserved
    usePomodoroStore.getState().pauseTimer(startMs + 610_000);
    expect(usePomodoroStore.getState().isRunning).toBe(false);
    expect(usePomodoroStore.getState().timeLeft).toBe(POMODORO_DURATIONS.focus - 610);

    // Resume and fast-forward past endsAt -> should finalize & invoke callback
    usePomodoroStore.getState().resumeTimer(startMs + 700_000);
    const endsAt = usePomodoroStore.getState().endsAt!;
    usePomodoroStore.getState().syncFromClock(endsAt + 100);

    expect(usePomodoroStore.getState().isRunning).toBe(false);
    expect(usePomodoroStore.getState().completedSessions).toBe(1);
    expect(usePomodoroStore.getState().mode).toBe('short_break');
    expect(onPomodoroComplete).toHaveBeenCalledTimes(1);
    expect(onPomodoroComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'focus',
        taskId: 'task-1',
        taskTitle: 'Deep Work',
        completedSessions: 1,
      })
    );

    // Gym rest preset & Urge timer preset
    usePomodoroStore.getState().startGymRestTimer(60, 'Bench Press', startMs);
    expect(usePomodoroStore.getState().mode).toBe('gym_rest');
    expect(usePomodoroStore.getState().duration).toBe(60);

    usePomodoroStore.getState().startUrgeTimer('habit-quit-1', 'No Sugar', startMs);
    expect(usePomodoroStore.getState().mode).toBe('urge_10m');
    usePomodoroStore.getState().syncFromClock(startMs + POMODORO_DURATIONS.urge_10m * 1000 + 100);
    expect(usePomodoroStore.getState().pendingUrgeReflection).toBe(true);
  });

  it('useUserSettingsStore & useMoodStore persist settings, gamification, and mood', async () => {
    const settings = await useUserSettingsStore.getState().loadSettings();
    expect(settings.level).toBe(1);

    await useUserSettingsStore.getState().awardXp(250, 15);
    expect(useUserSettingsStore.getState().settings?.xp).toBe(250);
    expect(useUserSettingsStore.getState().settings?.level).toBe(3);
    expect(useUserSettingsStore.getState().settings?.gems).toBe(15);

    await useUserSettingsStore.getState().setModuleVisibility({ habitOnlyMode: true });
    expect(useUserSettingsStore.getState().getModuleVisibility().showFinance).toBe(false);

    await useMoodStore.getState().setMood('happy', '2026-12-01');
    expect(useMoodStore.getState().getMoodForDate('2026-12-01')?.mood).toBe('happy');
  });

  it('useUserSettingsStore persists multi-material appearance preferences across reloads', async () => {
    const initial = await useUserSettingsStore.getState().loadSettings();
    expect(initial).toBeTruthy();
    expect(useUserSettingsStore.getState().themeId).toBe('glacier-prism');
    expect(useUserSettingsStore.getState().designStyle).toBe('liquid-glass');
    expect(useUserSettingsStore.getState().accentId).toBe('theme');
    expect(useUserSettingsStore.getState().reducedEffects).toBe(false);

    await useUserSettingsStore.getState().setThemeId('velvet-aurora');
    await useUserSettingsStore.getState().setDesignStyle('frosted-aurora');
    await useUserSettingsStore.getState().setAccentId('glacier');
    await useUserSettingsStore.getState().setMode('light');
    await useUserSettingsStore.getState().setReducedEffects(true);

    // Reload cleanly from KV store
    useUserSettingsStore.getState().resetStore();
    expect(useUserSettingsStore.getState().themeId).toBe('glacier-prism');
    await useUserSettingsStore.getState().loadSettings();

    const restored = useUserSettingsStore.getState();
    expect(restored.themeId).toBe('velvet-aurora');
    expect(restored.designStyle).toBe('frosted-aurora');
    expect(restored.accentId).toBe('glacier');
    expect(restored.mode).toBe('light');
    expect(restored.reducedEffects).toBe(true);
    // Non-legacy accent ('glacier') should NOT overwrite legacy core UserSettings.accent
    expect(restored.settings?.accent).toBe('mint');
  });

  it('useFinanceStore splitTransactionWithFriend supports multi-friend splits, ₹0 personal share, borrowed offsets, and reloads from storage', async () => {
    const card = await useFinanceStore.getState().createAccount({
      name: 'Slice Card',
      type: 'credit_card',
      balance: 0,
      creditLimit: 50000,
      billingDay: 15,
      dueDay: 2,
      currency: 'INR',
      color: '#0ea5e9',
      icon: 'CreditCard',
      isDefault: true,
      archived: false,
    });
    const foodCat = await useFinanceStore.getState().createCategory({
      name: 'Food & Dining',
      slug: 'food-dining',
      type: 'expense',
      icon: 'Utensils',
      color: '#f97316',
      monthlyBudgetLimit: 5000,
      subcategories: [],
      order: 0,
      isSystem: true,
      archived: false,
    });
    const debtCat = await useFinanceStore.getState().createCategory({
      name: 'EMIs & Repayments',
      slug: 'emis-debt-repayment',
      type: 'expense',
      icon: 'Landmark',
      color: '#10b981',
      monthlyBudgetLimit: 0,
      subcategories: [],
      order: 1,
      isSystem: true,
      archived: false,
    });

    // Existing borrowed debt of ₹40 owed to Aadi
    await useFinanceStore.getState().createDebtRecord({
      personName: 'Aadi',
      direction: 'borrowed',
      title: 'Snacks',
      principalAmount: 40,
      totalRepaidAmount: 0,
      remainingAmount: 40,
      startDate: '2026-12-09',
      repaymentSchedule: 'flexible',
      status: 'active',
      bucketType: 'everyday_split',
      color: '#ef4444',
    });

    const result = await useFinanceStore.getState().splitTransactionWithFriend({
      txData: {
        title: 'Team Dinner',
        amount: 200,
        type: 'expense',
        categoryId: foodCat.id,
        accountId: card.id,
        date: '2026-12-10',
      },
      splits: [
        { friendName: 'Aadi', friendShareAmount: 70 },
        { friendName: 'Rahul', friendShareAmount: 80 },
      ],
    });

    expect(result.transaction.amount).toBe(50);
    expect(result.debts).toHaveLength(2);

    const state = useFinanceStore.getState();
    const totalCardTxs = state.transactions
      .filter((t) => t.accountId === card.id)
      .reduce((sum, t) => sum + t.amount, 0);
    expect(totalCardTxs).toBe(200);

    const groupId = result.transaction.splitGroupId;
    expect(groupId).toBeTruthy();
    expect(state.transactions.every((t) => t.splitGroupId === groupId)).toBe(true);

    // Borrowed ₹40 to Aadi settled, excess ₹30 recorded as lent; Rahul owes ₹80
    const aadiLent = state.debtRecords.find(
      (d) => d.personName === 'Aadi' && d.direction === 'lent' && d.bucketType === 'everyday_split'
    );
    const rahulLent = state.debtRecords.find(
      (d) => d.personName === 'Rahul' && d.direction === 'lent' && d.bucketType === 'everyday_split'
    );
    expect(aadiLent?.remainingAmount).toBe(30);
    expect(rahulLent?.remainingAmount).toBe(80);
    expect(state.transactions.some((t) => t.categoryId === debtCat.id && t.amount === 30)).toBe(true);

    // Reject overallocation and duplicate friends
    await expect(
      useFinanceStore.getState().splitTransactionWithFriend({
        txData: {
          title: 'Over Split',
          amount: 100,
          type: 'expense',
          categoryId: foodCat.id,
          accountId: card.id,
          date: '2026-12-10',
        },
        splits: [
          { friendName: 'Aadi', friendShareAmount: 60 },
          { friendName: 'Rahul', friendShareAmount: 60 },
        ],
      })
    ).rejects.toThrow(/exceed total amount/i);

    // ₹0 personal share creates only friend legs
    const zeroSelf = await useFinanceStore.getState().splitTransactionWithFriend({
      txData: {
        title: 'Paid for Friends',
        amount: 150,
        type: 'expense',
        categoryId: foodCat.id,
        accountId: card.id,
        date: '2026-12-10',
      },
      splits: [
        { friendName: 'Aadi', friendShareAmount: 90 },
        { friendName: 'Vikram', friendShareAmount: 60 },
      ],
    });
    expect(zeroSelf.transactions).toHaveLength(2);
    expect(zeroSelf.transactions.every((t) => t.subcategory === 'Friend Split')).toBe(true);

    // Reload from memory DB to confirm SQLite/storage persistence
    useFinanceStore.getState().resetStore();
    await useFinanceStore.getState().loadFinance();
    expect(useFinanceStore.getState().debtRecords.length).toBeGreaterThanOrEqual(4);
  });
  it('hydrates only the named finance tables and reverses both transfer legs exactly once', async () => {
    const db = getControllersRuntime().db;
    const finance = useFinanceStore.getState();
    for (const [id, balance] of [['source', 100], ['target', 50]] as const) {
      await db.financeAccounts.add({ id, userId, name: id, balance, type: 'bank' });
    }
    const reads = vi.spyOn(db, 'getTable');
    await finance.loadFinance(['financeAccounts']);
    expect(reads.mock.calls.map(([name]) => name)).toEqual(['financeAccounts']);
    reads.mockRestore();
    const row = await finance.createTransaction({
      type: 'transfer', title: 'Transfer', date: '2026-12-01', amount: 15,
      accountId: 'source', toAccountId: 'target', categoryId: 'transfer',
    });
    await finance.updateTransaction(row.id, { amount: 20 });
    expect((await db.financeAccounts.get('source'))?.balance).toBe(80);
    expect((await db.financeAccounts.get('target'))?.balance).toBe(70);
    await Promise.all([finance.deleteTransaction(row.id), finance.deleteTransaction(row.id)]);
    expect(useFinanceStore.getState().accounts.map((acc) => acc.balance)).toEqual([100, 50]);
    expect((await db.financeTransactions.get(row.id))?.deletedAt).toBeTruthy();
  });

  it('publishes only committed tables once and suppresses rolled-back mutations', async () => {
    const source = createMemoryDatabaseAdapter();
    const triggerTables = vi.fn();
    configureControllersRuntime({ db: source, kv: createMemoryKv(), getUserId: () => userId, triggerTables });
    const { db } = getControllersRuntime();
    await expect(db.transaction(['goals', 'tasks'], async (tx) => {
      await tx.goals.add({ id: 'rolled-back', userId });
      throw new Error('cancel');
    })).rejects.toThrow('cancel');
    expect(triggerTables).not.toHaveBeenCalled();
    await db.transaction(['goals', 'milestones', 'tasks'], async (tx) => {
      await tx.goals.add({ id: 'goal', userId });
      await tx.transaction(['milestones'], async (nested) => {
        await nested.milestones.add({ id: 'step', goalId: 'goal', userId });
      });
      await tx.goals.update('goal', { title: 'Changed' });
    });
    expect(triggerTables.mock.calls).toEqual([[['goals', 'milestones']]]);
  });

});
