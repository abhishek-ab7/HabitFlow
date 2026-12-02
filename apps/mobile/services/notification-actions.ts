import {
  generateUuid,
  getLocalIsoDate,
  getNowIso,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceRecurringBill,
  type FinanceTransaction,
  type HabitCompletion,
  type KeyValueStorageAdapter,
} from '@habitflow/core';
import type { LocalDatabaseAdapter, StorageRecord } from '@habitflow/storage';
import {
  BILL_REMINDERS_CHANNEL_ID,
  BILL_REMINDER_CATEGORY_ID,
  HABIT_REMINDERS_CHANNEL_ID,
  HABIT_REMINDER_CATEGORY_ID,
  type AlertNotificationsAdapter,
} from './alert-notifications';

export interface UpiApproveActionInput {
  db: LocalDatabaseAdapter;
  kv?: KeyValueStorageAdapter | null;
  userId?: string | null;
  eventId: string;
  amount: number;
  merchant: string;
  type: 'expense' | 'income';
  snippet?: string;
  todayIso?: string;
}

export interface HabitActionInput {
  db: LocalDatabaseAdapter;
  userId?: string | null;
  habitId: string;
  todayIso?: string;
}

export interface BillMarkPaidInput {
  db: LocalDatabaseAdapter;
  userId?: string | null;
  alertId: string;
  title: string;
  amount: number;
  billId?: string;
  emiId?: string;
  accountId?: string;
  dueDate?: string;
  todayIso?: string;
}

export interface SnoozeActionInput {
  title: string;
  body: string;
  kind: 'habit' | 'bill';
  data: Record<string, unknown>;
  delayMinutes: number;
  notificationsImpl?: AlertNotificationsAdapter | null;
}

export interface PendingNativeActionPayload {
  actionId: string;
  kind: 'UPI_APPROVE' | 'POMODORO_COMPLETE_HABIT';
  eventId?: string;
  amount?: number;
  merchant?: string;
  type?: 'expense' | 'income';
  snippet?: string;
  habitId?: string;
}

function normalizeIsoDate(todayIso?: string): string {
  return (todayIso ?? getLocalIsoDate()).slice(0, 10);
}

function filterActive<T>(rows: StorageRecord[], userId?: string | null): T[] {
  return rows.filter((row) => {
    if (row.deletedAt) return false;
    if (!userId) return true;
    const owner = (row.userId ?? row.user_id) as string | undefined;
    return !owner || owner === userId;
  }) as unknown as T[];
}

function isDone(record: HabitCompletion | undefined): boolean {
  if (!record || record.status === 'rest' || record.status === 'frozen') return false;
  return Boolean(record.completed || record.status === 'completed');
}

async function resolveDefaultAccountAndCategory(
  db: LocalDatabaseAdapter,
  txType: 'expense' | 'income',
  userId?: string | null
): Promise<{ account: FinanceAccount | null; categoryId: string }> {
  const [rawAccounts, rawCategories] = await Promise.all([
    db.financeAccounts.getAll(),
    db.financeCategories.getAll(),
  ]);
  const accounts = filterActive<FinanceAccount>(rawAccounts, userId);
  const categories = filterActive<FinanceCategory>(rawCategories, userId);
  const account = accounts.find((a) => a.isDefault) ?? accounts[0] ?? null;
  const categoryId =
    categories.find((c) => c.type === txType)?.id ?? categories[0]?.id ?? '';
  return { account, categoryId };
}

/**
 * Idempotently logs an approved UPI/SMS transaction into local SQLite
 * and updates the default account balance.
 */
export async function executeUpiApproveAction(
  input: UpiApproveActionInput
): Promise<{ created: boolean; transactionId?: string }> {
  const { db, userId, eventId, amount, merchant, type, snippet, todayIso } = input;
  const cleanAmount = Number(amount);
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    return { created: false };
  }

  const marker = `upi_approve:${eventId}`;
  const existing = filterActive<FinanceTransaction>(
    await db.financeTransactions.getAll(),
    userId
  ).find((tx) => (tx.notes ?? '').includes(marker));
  if (existing) {
    return { created: false, transactionId: existing.id };
  }

  const cleanDate = normalizeIsoDate(todayIso);
  const nowIso = getNowIso();
  const { account, categoryId } = await resolveDefaultAccountAndCategory(db, type, userId);
  const id = generateUuid();

  const record: FinanceTransaction = {
    id,
    userId: userId ?? 'local',
    title: merchant.trim() || `UPI ${type === 'income' ? 'Credit' : 'Expense'}`,
    amount: cleanAmount,
    type,
    categoryId,
    accountId: account?.id ?? '',
    date: cleanDate,
    monthKey: cleanDate.slice(0, 7),
    tags: ['upi-auto'],
    isRecurring: false,
    needsReview: false,
    notes: `${marker}${snippet ? ` | ${snippet.slice(0, 120)}` : ''}`,
    createdAt: nowIso,
    updatedAt: nowIso,
    deletedAt: null,
  };

  await db.financeTransactions.put(record as unknown as StorageRecord);

  if (account) {
    const delta = type === 'income' ? cleanAmount : -cleanAmount;
    await db.financeAccounts.update(account.id, {
      balance: Number(account.balance ?? 0) + delta,
      updatedAt: nowIso,
    });
  }

  return { created: true, transactionId: id };
}

/**
 * Idempotently marks a habit as completed for today (used by notification
 * "Done" button and Pomodoro linked-habit auto-checkoff).
 */
export async function executeHabitDoneAction(
  input: HabitActionInput
): Promise<{ updated: boolean }> {
  const { db, userId, habitId, todayIso } = input;
  if (!habitId) return { updated: false };
  const cleanDate = normalizeIsoDate(todayIso);
  const nowIso = getNowIso();

  const existing = filterActive<HabitCompletion>(await db.completions.getAll(), userId).find(
    (c) => c.habitId === habitId && (c.date ?? '').slice(0, 10) === cleanDate
  );

  if (existing) {
    if (isDone(existing)) {
      return { updated: false };
    }
    await db.completions.update(existing.id, {
      completed: true,
      status: 'completed',
      skipped: false,
      updatedAt: nowIso,
    });
    return { updated: true };
  }

  const habit = await db.habits.get(habitId);
  await db.completions.add({
    id: generateUuid(),
    userId: userId ?? ((habit?.userId as string | undefined) || 'local-user'),
    habitId,
    date: cleanDate,
    completed: true,
    status: 'completed',
    skipped: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  return { updated: true };
}

/**
 * Idempotently logs a bill/EMI payment from a notification "Mark Paid" action
 * and advances recurring bill / EMI status when matched.
 */
export async function executeBillMarkPaidAction(
  input: BillMarkPaidInput
): Promise<{ created: boolean; transactionId?: string }> {
  const { db, userId, alertId, title, amount, billId, emiId, accountId, todayIso } = input;
  const cleanDate = normalizeIsoDate(todayIso);
  const monthKey = cleanDate.slice(0, 7);
  const marker = `bill_paid:${billId || emiId || alertId}:${monthKey}`;

  const existing = filterActive<FinanceTransaction>(
    await db.financeTransactions.getAll(),
    userId
  ).find((tx) => (tx.notes ?? '').includes(marker));
  if (existing) {
    return { created: false, transactionId: existing.id };
  }

  const cleanAmount = Number(amount);
  const nowIso = getNowIso();
  const resolved = await resolveDefaultAccountAndCategory(db, 'expense', userId);
  const targetAccountId = accountId || resolved.account?.id || '';
  const id = generateUuid();

  if (Number.isFinite(cleanAmount) && cleanAmount > 0) {
    const record: FinanceTransaction = {
      id,
      userId: userId ?? 'local',
      title: title.trim() || 'Bill Payment',
      amount: cleanAmount,
      type: 'expense',
      categoryId: resolved.categoryId,
      accountId: targetAccountId,
      date: cleanDate,
      monthKey,
      tags: ['bill-paid'],
      isRecurring: true,
      needsReview: false,
      notes: marker,
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    };
    await db.financeTransactions.put(record as unknown as StorageRecord);

    if (resolved.account && resolved.account.id === targetAccountId) {
      await db.financeAccounts.update(resolved.account.id, {
        balance: Number(resolved.account.balance ?? 0) - cleanAmount,
        updatedAt: nowIso,
      });
    }
  }

  if (billId) {
    const bills = filterActive<FinanceRecurringBill>(await db.financeRecurringBills.getAll(), userId);
    const match = bills.find((b) => b.id === billId);
    if (match) {
      await db.financeRecurringBills.update(match.id, {
        lastPaidAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  return { created: true, transactionId: id };
}

/**
 * Reschedules a snoozed Habit (1h) or Bill (1d) notification.
 */
export async function executeSnoozeNotificationAction(
  input: SnoozeActionInput
): Promise<string | null> {
  const api =
    input.notificationsImpl ??
    ((await import('expo-notifications')) as unknown as AlertNotificationsAdapter);
  if (!api?.scheduleNotificationAsync) return null;

  const isHabit = input.kind === 'habit';
  const channelId = isHabit ? HABIT_REMINDERS_CHANNEL_ID : BILL_REMINDERS_CHANNEL_ID;
  const categoryIdentifier = isHabit ? HABIT_REMINDER_CATEGORY_ID : BILL_REMINDER_CATEGORY_ID;
  const seconds = Math.max(60, Math.round(input.delayMinutes * 60));

  return api.scheduleNotificationAsync({
    content: {
      title: input.title,
      body: input.body,
      sound: true,
      categoryIdentifier,
      data: input.data,
    },
    trigger: {
      type: api.SchedulableTriggerInputTypes?.TIME_INTERVAL ?? 'timeInterval',
      seconds,
      channelId,
    },
  });
}

/**
 * Executes a queued native action payload (`UPI_APPROVE` or `POMODORO_COMPLETE_HABIT`).
 */
export async function executePendingNativeAction(
  db: LocalDatabaseAdapter,
  payload: PendingNativeActionPayload,
  userId?: string | null
): Promise<boolean> {
  if (payload.kind === 'UPI_APPROVE') {
    await executeUpiApproveAction({
      db,
      userId,
      eventId: payload.eventId || payload.actionId,
      amount: Number(payload.amount ?? 0),
      merchant: payload.merchant || 'UPI Transaction',
      type: payload.type === 'income' ? 'income' : 'expense',
      snippet: payload.snippet,
    });
    return true;
  }

  if (payload.kind === 'POMODORO_COMPLETE_HABIT' && payload.habitId) {
    await executeHabitDoneAction({
      db,
      userId,
      habitId: payload.habitId,
    });
    return true;
  }

  return false;
}
