import {
  formatINR,
  generateUuid,
  getLocalIsoDate,
  getNowIso,
  type FinanceBudget,
  type FinanceTransaction,
  type Habit,
  type HabitCompletion,
  type KeyValueStorageAdapter,
} from '@habitflow/core';
import type { LocalDatabaseAdapter, StorageRecord } from '@habitflow/storage';
import { BIOMETRIC_LOCK_KV_KEY } from './alert-notifications';

export { BIOMETRIC_LOCK_KV_KEY };

export const MASKED_RUPEE_DISPLAY = '₹ ••••';
export const MAX_WIDGET_HABITS = 5;

export interface HabitWidgetItem {
  id: string;
  name: string;
  icon: string;
  completed: boolean;
}

export interface HabitsWidgetSnapshot {
  date: string;
  completedCount: number;
  totalCount: number;
  items: HabitWidgetItem[];
}

export interface SafeSpendWidgetSnapshot {
  monthKey: string;
  dailySafeSpend: number;
  remainingMonthly: number;
  monthlyBudget: number;
  totalSpent: number;
  remainingDays: number;
  budgetUsedPercent: number;
  isMasked: boolean;
  displayAmount: string;
}

export interface HabitsWidgetQueryParams {
  db: LocalDatabaseAdapter;
  userId?: string | null;
  todayIso?: string;
}

export interface WidgetHabitToggleParams extends HabitsWidgetQueryParams {
  habitId: string;
}

export interface SafeSpendWidgetQueryParams extends HabitsWidgetQueryParams {
  kv?: KeyValueStorageAdapter | null;
}

function normalizeIsoDate(todayIso?: string): string {
  return (todayIso ?? getLocalIsoDate()).slice(0, 10);
}

function filterOwnedActiveRows<T>(rows: StorageRecord[], userId?: string | null): T[] {
  return rows.filter((row) => {
    if (row.deletedAt) return false;
    if (!userId) return true;
    const owner = (row.userId ?? row.user_id) as string | undefined;
    return !owner || owner === userId;
  }) as unknown as T[];
}

function isCompletionDone(record: HabitCompletion | undefined): boolean {
  if (!record || record.status === 'rest' || record.status === 'frozen') return false;
  return Boolean(record.completed || record.status === 'completed');
}

function computeRemainingDaysInMonth(cleanDate: string): number {
  const [year, month, day] = cleanDate.split('-').map(Number);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return 1;
  return Math.max(1, new Date(year, month, 0).getDate() - day + 1);
}

/** Reads up to 5 active non-archived habits sorted by `order` + today's completions. */
export async function getHabitsWidgetSnapshot(
  params: HabitsWidgetQueryParams
): Promise<HabitsWidgetSnapshot> {
  const { db, userId, todayIso } = params;
  const cleanDate = normalizeIsoDate(todayIso);
  const [rawHabits, rawCompletions] = await Promise.all([
    db.habits.getAll(),
    db.completions.getAll(),
  ]);

  const activeHabits = filterOwnedActiveRows<Habit>(rawHabits, userId)
    .filter((habit) => !habit.archived)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));

  const completionByHabitId = new Map<string, HabitCompletion>();
  for (const c of filterOwnedActiveRows<HabitCompletion>(rawCompletions, userId)) {
    if ((c.date ?? '').slice(0, 10) === cleanDate) completionByHabitId.set(c.habitId, c);
  }

  let completedCount = 0;
  for (const habit of activeHabits) {
    if (isCompletionDone(completionByHabitId.get(habit.id))) completedCount += 1;
  }

  const items: HabitWidgetItem[] = activeHabits.slice(0, MAX_WIDGET_HABITS).map((habit) => ({
    id: habit.id,
    name: habit.name,
    icon: habit.icon?.trim() || '•',
    completed: isCompletionDone(completionByHabitId.get(habit.id)),
  }));

  return { date: cleanDate, completedCount, totalCount: activeHabits.length, items };
}

/**
 * Toggles today's completion in `LocalDatabaseAdapter` (marks `isDirty: true` +
 * increments `generationCounter` for next Supabase sync) and returns updated snapshot.
 */
export async function handleWidgetHabitToggle(
  params: WidgetHabitToggleParams
): Promise<HabitsWidgetSnapshot> {
  const { db, userId, habitId, todayIso } = params;
  const cleanDate = normalizeIsoDate(todayIso);
  const now = getNowIso();
  const existing = filterOwnedActiveRows<HabitCompletion>(await db.completions.getAll(), userId).find(
    (c) => c.habitId === habitId && (c.date ?? '').slice(0, 10) === cleanDate
  );

  if (existing) {
    const nextCompleted = !isCompletionDone(existing);
    await db.completions.update(existing.id, {
      completed: nextCompleted,
      status: nextCompleted ? 'completed' : 'missed',
      skipped: false,
      updatedAt: now,
    });
  } else {
    const habit = await db.habits.get(habitId);
    await db.completions.add({
      id: generateUuid(),
      userId: userId ?? ((habit?.userId as string | undefined) || 'local-user'),
      habitId,
      date: cleanDate,
      completed: true,
      status: 'completed',
      skipped: false,
      createdAt: now,
      updatedAt: now,
    });
  }

  return getHabitsWidgetSnapshot({ db, userId, todayIso: cleanDate });
}

/**
 * Computes daily safe spend (`₹`) and monthly budget progress, masking the rupee figure
 * as `'₹ ••••'` (`isMasked: true`) when biometric lock (`habitflow_finance_biometric_lock`) is enabled.
 */
export async function getSafeSpendWidgetSnapshot(
  params: SafeSpendWidgetQueryParams
): Promise<SafeSpendWidgetSnapshot> {
  const { db, kv, userId, todayIso } = params;
  const cleanDate = normalizeIsoDate(todayIso);
  const monthKey = cleanDate.slice(0, 7);

  const [rawTransactions, rawBudgets, biometricLockValue] = await Promise.all([
    db.financeTransactions.getAll(),
    db.financeBudgets.getAll(),
    Promise.resolve(kv?.getItem(BIOMETRIC_LOCK_KV_KEY) ?? null),
  ]);

  const totalSpent = filterOwnedActiveRows<FinanceTransaction>(rawTransactions, userId)
    .filter((tx) => tx.type === 'expense' && (tx.monthKey || (tx.date ?? '').slice(0, 7)) === monthKey)
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

  const monthBudget = filterOwnedActiveRows<FinanceBudget>(rawBudgets, userId).find(
    (b) => b.monthKey === monthKey
  );
  const monthlyBudget =
    monthBudget && monthBudget.totalBudget > 0
      ? monthBudget.totalBudget
      : (monthBudget?.expectedIncome ?? 0);

  const remainingDays = computeRemainingDaysInMonth(cleanDate);
  const remainingMonthly = monthlyBudget - totalSpent;
  const dailySafeSpend = Math.max(0, Math.round(remainingMonthly / remainingDays));
  const budgetUsedPercent =
    monthlyBudget > 0 ? Math.min(100, Math.max(0, Math.round((totalSpent / monthlyBudget) * 100))) : 0;

  const isMasked = biometricLockValue === 'true';
  return {
    monthKey,
    dailySafeSpend,
    remainingMonthly,
    monthlyBudget,
    totalSpent,
    remainingDays,
    budgetUsedPercent,
    isMasked,
    displayAmount: isMasked ? MASKED_RUPEE_DISPLAY : formatINR(dailySafeSpend),
  };
}

export interface WidgetQuickExpenseParams extends SafeSpendWidgetQueryParams {
  amount: number;
  label?: string;
}

/**
 * Logs a 1-tap expense directly from the QuickExpenseWidget into local SQLite
 * (marked `needsReview: true`) and returns the refreshed Safe Spend snapshot.
 */
export async function handleWidgetQuickExpense(
  params: WidgetQuickExpenseParams
): Promise<SafeSpendWidgetSnapshot> {
  const { db, kv, userId, todayIso, amount, label } = params;
  const cleanDate = normalizeIsoDate(todayIso);
  const cleanAmount = Number(amount);

  if (Number.isFinite(cleanAmount) && cleanAmount > 0) {
    const [rawAccounts, rawCategories] = await Promise.all([
      db.financeAccounts.getAll(),
      db.financeCategories.getAll(),
    ]);

    const activeAccounts = filterOwnedActiveRows<{ id: string; isDefault?: boolean }>(
      rawAccounts as Array<{ id: string; userId?: string | null; deletedAt?: string | null; isDefault?: boolean }>,
      userId
    );
    const activeCategories = filterOwnedActiveRows<{ id: string; type?: string }>(
      rawCategories as Array<{ id: string; userId?: string | null; deletedAt?: string | null; type?: string }>,
      userId
    );

    const accountId =
      activeAccounts.find((a) => a.isDefault)?.id ?? activeAccounts[0]?.id ?? '';
    const categoryId =
      activeCategories.find((c) => c.type === 'expense')?.id ?? activeCategories[0]?.id ?? '';

    const nowIso = getNowIso();
    const record: FinanceTransaction = {
      id: generateUuid(),
      userId: userId ?? 'local',
      title: label?.trim() || `Quick Expense ₹${Math.round(cleanAmount)}`,
      amount: cleanAmount,
      type: 'expense',
      categoryId,
      accountId,
      date: cleanDate,
      monthKey: cleanDate.slice(0, 7),
      tags: [],
      isRecurring: false,
      needsReview: true,
      notes: 'Logged from Android Quick Expense Widget',
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    };

    await db.financeTransactions.put(record as unknown as StorageRecord);
  }

  return getSafeSpendWidgetSnapshot({ db, kv, userId, todayIso: cleanDate });
}
