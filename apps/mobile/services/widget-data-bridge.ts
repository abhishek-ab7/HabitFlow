import {
  formatINR,
  getLocalIsoDate,
  getIstIsoDate,
  calculateMonthlySummary,
  isFinanceModuleEnabled,
  type MonthlySummaryInput,
  type UserSettings,
  type Habit,
  type HabitCompletion,
  type KeyValueStorageAdapter,
} from '@habitflow/core';
import { mutateHabitCompletion, publishExternalMutation } from '@habitflow/controllers';
import { recordBackgroundTransaction } from './notification-actions';
import type { LocalDatabaseAdapter } from '@habitflow/storage';
import { readFinanceSummaryPreferences } from './finance-privacy-preferences';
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
  isHidden?: boolean;
  amountLabel?: string;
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
  const referenceDate = (todayIso ?? getIstIsoDate()).slice(0, 10);
  const monthKey = referenceDate.slice(0, 7);
  const settings = await db.getTable<UserSettings>('userSettings').getActive(userId);
  const isHidden = !isFinanceModuleEnabled(settings[0]);
  const lock = await Promise.resolve(kv?.getItem(BIOMETRIC_LOCK_KV_KEY) ?? null).catch(() => 'true');
  const preferences = await readFinanceSummaryPreferences(kv, userId ?? 'local-user');
  const isMasked = isHidden || (lock === 'true' && !preferences.widget);
  if (isMasked) {
    return {
      monthKey, dailySafeSpend: 0, remainingMonthly: 0, monthlyBudget: 0, totalSpent: 0,
      remainingDays: 0, budgetUsedPercent: 0, isMasked, isHidden,
      displayAmount: isHidden ? 'Finance hidden' : MASKED_RUPEE_DISPLAY,
    };
  }

  type Row<K extends keyof MonthlySummaryInput> = Extract<NonNullable<MonthlySummaryInput[K]>, { id: string }[]>[number];
  const read = <K extends keyof MonthlySummaryInput>(table: Parameters<LocalDatabaseAdapter['getTable']>[0]) =>
    db.getTable<Row<K>>(table).getActive(userId);
  const [transactions, budgets, categories, commitments, emiTrackers, debtRecords, debtInstallments,
    recurringBills, sipPlans, accounts, creditCardStatements] = await Promise.all([
    read<'transactions'>('financeTransactions'), read<'budgets'>('financeBudgets'),
    read<'categories'>('financeCategories'), read<'commitments'>('monthlyCommitments'),
    read<'emiTrackers'>('emiTrackers'), read<'debtRecords'>('debtRecords'),
    read<'debtInstallments'>('debtInstallments'), read<'recurringBills'>('financeRecurringBills'),
    read<'sipPlans'>('financeSipPlans'), read<'accounts'>('financeAccounts'),
    read<'creditCardStatements'>('creditCardStatements'),
  ]);
  const summary = calculateMonthlySummary({
    monthKey, referenceDate, transactions, budgets, categories, commitments, emiTrackers,
    debtRecords, debtInstallments, recurringBills, sipPlans, accounts, creditCardStatements,
  });
  const { totalSpent, monthlyBudget, remainingDaysInMonth, safeToSpendDaily, safeToSpendMonthly, dailySpendLimit } = summary;
  const budgetUsedPercent = monthlyBudget > 0 ? Math.min(100, Math.max(0, Math.round(totalSpent / monthlyBudget * 100))) : 0;
  const amountLabel = dailySpendLimit.status === 'budget_estimate' ? 'Budget estimate'
    : dailySpendLimit.status === 'cash_estimate' ? 'Cash estimate' : 'Safe Spend';
  return {
    monthKey, dailySafeSpend: safeToSpendDaily, remainingMonthly: safeToSpendMonthly, monthlyBudget, totalSpent,
    remainingDays: remainingDaysInMonth, budgetUsedPercent, isMasked, isHidden, amountLabel,
    displayAmount: dailySpendLimit.status === 'setup' ? 'Set up Finance' : formatINR(safeToSpendDaily),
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
  const settings = await db.getTable<UserSettings>('userSettings').getActive(userId);
  const preferences = await readFinanceSummaryPreferences(kv, userId ?? 'local-user');
  if (!isFinanceModuleEnabled(settings[0]) || !preferences.quickExpense) {
    return getSafeSpendWidgetSnapshot({ db, kv, userId, todayIso: cleanDate });
  }
  await recordBackgroundTransaction({
    db, userId, date: cleanDate, amount: Number(amount), type: 'expense', needsReview: true,
    title: label?.trim() || `Quick Expense ₹${Math.round(amount)}`,
    notes: 'Logged from Android Quick Expense Widget',
  });
  return getSafeSpendWidgetSnapshot({ db, kv, userId, todayIso: cleanDate });
}
