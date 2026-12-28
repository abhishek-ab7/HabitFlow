import { describe, expect, it } from 'vitest';
import type { KeyValueStorageAdapter } from '@habitflow/core';
import { createMemoryDatabaseAdapter } from '@habitflow/storage';
import {
  BIOMETRIC_LOCK_KV_KEY,
  MASKED_RUPEE_DISPLAY,
  getHabitsWidgetSnapshot,
  getSafeSpendWidgetSnapshot,
  handleWidgetHabitToggle,
  handleWidgetQuickExpense,
} from '../widget-data-bridge';

function createMemoryKv(initial?: Record<string, string>): KeyValueStorageAdapter {
  const store = new Map<string, string>(Object.entries(initial ?? {}));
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

describe('widget-data-bridge (Android Home Screen Widgets)', () => {
  it('getHabitsWidgetSnapshot returns sorted top 5 active habits and accurate completion count', async () => {
    const db = createMemoryDatabaseAdapter();
    const userId = 'user-1';
    const todayIso = '2026-04-15';

    // Seed 6 active habits out of order + 1 archived habit + 1 other user's habit
    const seedHabits = [
      { id: 'h-3', name: 'Read 20 Pages', order: 2, icon: '📚', archived: false, userId },
      { id: 'h-1', name: 'Morning Run', order: 0, icon: '🏃', archived: false, userId },
      { id: 'h-6', name: 'Evening Stretch', order: 5, icon: '🧘', archived: false, userId },
      { id: 'h-2', name: 'Drink Water', order: 1, icon: '💧', archived: false, userId },
      { id: 'h-5', name: 'Journal', order: 4, icon: '✍️', archived: false, userId },
      { id: 'h-4', name: 'Deep Work', order: 3, icon: '🎯', archived: false, userId },
      { id: 'h-archived', name: 'Old Habit', order: 0, icon: '🗄', archived: true, userId },
      { id: 'h-other', name: 'Other User Habit', order: 0, icon: '👤', archived: false, userId: 'user-2' },
    ];

    for (const h of seedHabits) {
      await db.habits.put({
        ...h,
        category: 'health',
        targetDaysPerWeek: 7,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-04-01T00:00:00.000Z',
      });
    }

    // Mark h-1 and h-4 completed today; h-2 completed yesterday (should not count today)
    await db.completions.put({
      id: 'comp-1',
      userId,
      habitId: 'h-1',
      date: todayIso,
      completed: true,
      status: 'completed',
      createdAt: '2026-04-15T06:00:00.000Z',
      updatedAt: '2026-04-15T06:00:00.000Z',
    });
    await db.completions.put({
      id: 'comp-4',
      userId,
      habitId: 'h-4',
      date: todayIso,
      completed: true,
      status: 'completed',
      createdAt: '2026-04-15T09:00:00.000Z',
      updatedAt: '2026-04-15T09:00:00.000Z',
    });
    await db.completions.put({
      id: 'comp-2-prev',
      userId,
      habitId: 'h-2',
      date: '2026-04-14',
      completed: true,
      status: 'completed',
      createdAt: '2026-04-14T08:00:00.000Z',
      updatedAt: '2026-04-14T08:00:00.000Z',
    });

    const snapshot = await getHabitsWidgetSnapshot({ db, userId, todayIso });

    expect(snapshot.date).toBe(todayIso);
    expect(snapshot.totalCount).toBe(6);
    expect(snapshot.completedCount).toBe(2);
    expect(snapshot.items).toHaveLength(5);
    expect(snapshot.items.map((item) => item.id)).toEqual(['h-1', 'h-2', 'h-3', 'h-4', 'h-5']);
    expect(snapshot.items[0]).toEqual({
      id: 'h-1',
      name: 'Morning Run',
      icon: '🏃',
      completed: true,
    });
    expect(snapshot.items[1]).toEqual({
      id: 'h-2',
      name: 'Drink Water',
      icon: '💧',
      completed: false,
    });
    expect(snapshot.items[3]?.completed).toBe(true);
  });

  it('handleWidgetHabitToggle flips completion state and marks adapter row isDirty: true + increments generationCounter', async () => {
    const db = createMemoryDatabaseAdapter();
    const userId = 'user-1';
    const todayIso = '2026-04-15';

    await db.habits.put({
      id: 'h-1',
      userId,
      name: 'Morning Run',
      category: 'health',
      targetDaysPerWeek: 7,
      order: 0,
      archived: false,
      icon: '🏃',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
    });

    // 1) First toggle creates a new completion with isDirty: true and generationCounter: 1
    const afterFirst = await handleWidgetHabitToggle({
      db,
      userId,
      habitId: 'h-1',
      todayIso,
    });
    expect(afterFirst.completedCount).toBe(1);
    expect(afterFirst.items[0]?.completed).toBe(true);

    const rowsAfterCreate = await db.completions.getAll();
    expect(rowsAfterCreate).toHaveLength(1);
    const createdRow = rowsAfterCreate[0]!;
    expect(createdRow.completed).toBe(true);
    expect(createdRow.status).toBe('completed');
    expect(createdRow.isDirty).toBe(true);
    expect(createdRow.generationCounter).toBe(1);

    // Simulate sync ack clearing isDirty before second toggle
    await db.completions.update(createdRow.id, { isDirty: false });
    const syncedRow = await db.completions.get(createdRow.id);
    expect(syncedRow?.isDirty).toBe(false);
    expect(syncedRow?.generationCounter).toBe(1);

    // 2) Second toggle flips completion off, sets isDirty: true, and increments generationCounter -> 2
    const afterSecond = await handleWidgetHabitToggle({
      db,
      userId,
      habitId: 'h-1',
      todayIso,
    });
    expect(afterSecond.completedCount).toBe(0);
    expect(afterSecond.items[0]?.completed).toBe(false);

    const toggledRow = await db.completions.get(createdRow.id);
    expect(toggledRow?.completed).toBe(false);
    expect(toggledRow?.status).toBe('missed');
    expect(toggledRow?.isDirty).toBe(true);
    expect(toggledRow?.generationCounter).toBe(2);
  });

  it('getSafeSpendWidgetSnapshot computes accurate daily safe spend and masks rupee figure when biometric lock is enabled', async () => {
    const db = createMemoryDatabaseAdapter();
    const userId = 'user-1';
    // April 2026 has 30 days. On 2026-04-21, remaining days inclusive = 30 - 21 + 1 = 10 days.
    const todayIso = '2026-04-21';

    await db.financeBudgets.put({
      id: 'budget-2026-04',
      userId,
      monthKey: '2026-04',
      totalBudget: 30000,
      expectedIncome: 80000,
      currency: 'INR',
      createdAt: '2026-04-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
    });

    // Total expenses in April = 12,000 + 6,000 = 18,000 (income & deleted expense must be ignored)
    await db.financeTransactions.put({
      id: 'tx-1',
      userId,
      title: 'Groceries',
      amount: 12000,
      type: 'expense',
      categoryId: 'cat-food',
      accountId: 'acc-1',
      date: '2026-04-05',
      monthKey: '2026-04',
      tags: [],
      isRecurring: false,
      createdAt: '2026-04-05T10:00:00.000Z',
      updatedAt: '2026-04-05T10:00:00.000Z',
    });
    await db.financeTransactions.put({
      id: 'tx-2',
      userId,
      title: 'Dining & Coffee',
      amount: 6000,
      type: 'expense',
      categoryId: 'cat-food',
      accountId: 'acc-1',
      date: '2026-04-12',
      monthKey: '2026-04',
      tags: [],
      isRecurring: false,
      createdAt: '2026-04-12T18:00:00.000Z',
      updatedAt: '2026-04-12T18:00:00.000Z',
    });
    await db.financeTransactions.put({
      id: 'tx-income',
      userId,
      title: 'Salary',
      amount: 80000,
      type: 'income',
      categoryId: 'cat-income',
      accountId: 'acc-1',
      date: '2026-04-01',
      monthKey: '2026-04',
      tags: [],
      isRecurring: true,
      createdAt: '2026-04-01T09:00:00.000Z',
      updatedAt: '2026-04-01T09:00:00.000Z',
    });
    await db.financeTransactions.put({
      id: 'tx-deleted',
      userId,
      title: 'Cancelled Order',
      amount: 5000,
      type: 'expense',
      categoryId: 'cat-shop',
      accountId: 'acc-1',
      date: '2026-04-10',
      monthKey: '2026-04',
      tags: [],
      isRecurring: false,
      deletedAt: '2026-04-10T12:00:00.000Z',
      createdAt: '2026-04-10T10:00:00.000Z',
      updatedAt: '2026-04-10T12:00:00.000Z',
    });

    // Unlocked KV -> remaining = 30,000 - 18,000 = 12,000 across 10 days => ₹1,200/day, 60% used
    const unlockedKv = createMemoryKv({ [BIOMETRIC_LOCK_KV_KEY]: 'false' });
    const unlocked = await getSafeSpendWidgetSnapshot({
      db,
      kv: unlockedKv,
      userId,
      todayIso,
    });

    expect(unlocked.monthKey).toBe('2026-04');
    expect(unlocked.monthlyBudget).toBe(30000);
    expect(unlocked.totalSpent).toBe(18000);
    expect(unlocked.remainingMonthly).toBe(12000);
    expect(unlocked.remainingDays).toBe(10);
    expect(unlocked.dailySafeSpend).toBe(1200);
    expect(unlocked.budgetUsedPercent).toBe(60);
    expect(unlocked.isMasked).toBe(false);
    expect(unlocked.displayAmount).toBe('₹1,200');

    // Biometric lock enabled -> masks rupee figure as '₹ ••••' (isMasked: true)
    const lockedKv = createMemoryKv({ [BIOMETRIC_LOCK_KV_KEY]: 'true' });
    const locked = await getSafeSpendWidgetSnapshot({
      db,
      kv: lockedKv,
      userId,
      todayIso,
    });

    expect(locked.isMasked).toBe(true);
    expect(locked.displayAmount).toBe('₹ ••••');
    expect(locked.displayAmount).toBe(MASKED_RUPEE_DISPLAY);
    expect(locked.dailySafeSpend).toBe(0);
    expect(locked.budgetUsedPercent).toBe(0);
    expect(locked.totalSpent).toBe(0);
    expect(locked.monthlyBudget).toBe(0);
    expect(locked.remainingMonthly).toBe(0);
  });

  it('handleWidgetQuickExpense inserts an expense row and reduces remaining daily safe spend', async () => {
    const db = createMemoryDatabaseAdapter();
    const userId = 'user-1';
    const todayIso = '2026-04-21';

    await db.financeBudgets.put({
      id: 'b-1',
      userId,
      monthKey: '2026-04',
      totalBudget: 10000,
      expectedIncome: 50000,
      currency: 'INR',
      createdAt: '2026-04-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
    });

    const snap = await handleWidgetQuickExpense({
      db,
      kv: createMemoryKv(),
      userId,
      todayIso,
      amount: 200,
      label: 'Quick ₹200',
    });

    const txs = await db.financeTransactions.getAll();
    expect(txs).toHaveLength(1);
    expect(txs[0]?.amount).toBe(200);
    expect(txs[0]?.needsReview).toBe(true);
    expect(snap.totalSpent).toBe(200);
    expect(snap.dailySafeSpend).toBe(980);
  });
});
