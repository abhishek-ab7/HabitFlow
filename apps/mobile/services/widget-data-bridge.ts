import {
  formatINR,
  getLocalIsoDate,
  type FinanceBudget,
  type FinanceTransaction,
  type Habit,
  type HabitCompletion,
  type KeyValueStorageAdapter,
} from '@habitflow/core';
import { mutateHabitCompletion, publishExternalMutation } from '@habitflow/controllers';
import { recordBackgroundTransaction } from './notification-actions';
import type { LocalDatabaseAdapter } from '@habitflow/storage';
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
    db.getTable<Habit>('habits').getActive(userId, { includeUnowned: true }),
    db.getTable<HabitCompletion>('completions').getActive(userId, { includeUnowned: true }),
  ]);

  const activeHabits = rawHabits
    .filter((habit) => !habit.archived)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));

  const completionByHabitId = new Map<string, HabitCompletion>();
  for (const c of rawCompletions) {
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
  const row = await mutateHabitCompletion(db, habitId, cleanDate, userId, (existing) => {
    const completed = !isCompletionDone(existing);
    return { completed, status: completed ? 'completed' : 'missed', skipped: false };
  });
  if (row) await publishExternalMutation(db, ['completions']);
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
    db.getTable<FinanceTransaction>('financeTransactions').getActive(userId, { includeUnowned: true }),
    db.getTable<FinanceBudget>('financeBudgets').getActive(userId, { includeUnowned: true }),
    Promise.resolve(kv?.getItem(BIOMETRIC_LOCK_KV_KEY) ?? null),
  ]);

  const totalSpent = rawTransactions
    .filter((tx) => tx.type === 'expense' && (tx.monthKey || (tx.date ?? '').slice(0, 7)) === monthKey)
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

  const monthBudget = rawBudgets.find(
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
  await recordBackgroundTransaction({
    db, userId, date: cleanDate, amount: Number(amount), type: 'expense', needsReview: true,
    title: label?.trim() || `Quick Expense ₹${Math.round(amount)}`,
    notes: 'Logged from Android Quick Expense Widget',
  });
  return getSafeSpendWidgetSnapshot({ db, kv, userId, todayIso: cleanDate });
}
