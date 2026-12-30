import {
  advanceRecurringBillDueDate,
  computeTransactionDedupKey,
  getLocalIsoDate,
  getNowIso,
  isDuplicateFinanceTransaction,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceRecurringBill,
  type EmiTracker,
  type FinanceTransaction,
  type KeyValueStorageAdapter,
} from '@habitflow/core';
import { insertFinanceTransaction, mutateHabitCompletion, publishExternalMutation } from '@habitflow/controllers';
import type { LocalDatabaseAdapter, SyncTableName } from '@habitflow/storage';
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

interface BackgroundTransaction {
  db: LocalDatabaseAdapter;
  userId?: string | null;
  title: string;
  type: 'expense' | 'income';
  amount: number;
  date: string;
  notes: string;
  marker?: string;
  confirmedCapture?: boolean;
  tags?: string[];
  needsReview?: boolean;
  accountId?: string;
  categoryId?: string;
  dedupKey?: string;
  referenceId?: string;
  billId?: string;
  emiId?: string;
  dueMonth?: string;
}

export async function recordBackgroundTransaction(input: BackgroundTransaction): Promise<{ created: boolean; transactionId?: string }> {
  if (!Number.isFinite(input.amount) || input.amount <= 0) return { created: false };
  const { db, userId, type, date, billId, emiId } = input;
  const changed: SyncTableName[] = ['financeTransactions', 'financeAccounts'];
  if (billId) changed.push('financeRecurringBills');
  if (emiId) changed.push('emiTrackers');
  const result = await db.transaction([...changed, 'financeCategories'], async (tx) => {
    const accounts = await tx.getTable<FinanceAccount>('financeAccounts').getActive(userId, { includeUnowned: true });
    const account = input.accountId ? accounts.find((a) => a.id === input.accountId)
      : accounts.find((a) => a.isDefault && !a.archived) ?? accounts.find((a) => !a.archived);
    const owner = userId ?? account?.userId ?? 'local-user';
    const existingRows = await tx.getTable<FinanceTransaction>('financeTransactions').getActive(owner, { includeUnowned: true });
    if (input.marker) {
      const existing = existingRows.find((t) => t.notes?.split(' | ')[0] === input.marker);
      if (existing) return { created: false, transactionId: existing.id };
    }
    const dedupKey = input.dedupKey || computeTransactionDedupKey({
      amount: input.amount,
      date,
      merchant: input.title,
      referenceId: input.referenceId,
      type,
    });
    if (input.confirmedCapture) {
      if (!account || account.archived || account.userId !== owner || !userId) throw new Error('Select an active account first');
      if (input.referenceId && existingRows.some(t => t.tags?.includes('ref:' + input.referenceId))) {
        return { created: false };
      }
    }
    if (
      !input.confirmedCapture &&
      !billId &&
      !emiId &&
      isDuplicateFinanceTransaction(
        { amount: input.amount, date, merchant: input.title, referenceId: input.referenceId, type, dedupKey },
        existingRows
      )
    ) {
      return { created: false };
    }

    const categories = await tx.getTable<FinanceCategory>('financeCategories').getActive(owner, { includeUnowned: true });
    const category =
      (input.categoryId ? categories.find((c) => c.id === input.categoryId) : undefined) ??
      categories.find((c) => !c.archived && c.type === type) ??
      categories.find((c) => !c.archived);
    const month = input.dueMonth ?? date.slice(0, 7);
    const now = getNowIso();
    if (billId) {
      const billTable = tx.getTable<FinanceRecurringBill>('financeRecurringBills');
      const bill = await billTable.get(billId);
      if (bill && (bill.deletedAt || (bill.userId && bill.userId !== owner) || bill.lastPaidMonthKey === month)) {
        return { created: false };
      }
      if (bill) {
        const nextDueDate =
          bill.cadence !== 'monthly' || bill.nextDueDate
            ? advanceRecurringBillDueDate(bill, date)
            : undefined;
        await tx.financeRecurringBills.update(billId, {
          lastPaidAt: now,
          lastPaidMonthKey: month,
          ...(nextDueDate ? { nextDueDate } : {}),
          updatedAt: now,
        });
      }
    }
    if (emiId) {
      const table = tx.getTable<EmiTracker>('emiTrackers');
      const emi = await table.get(emiId);
      if (emi && (emi.deletedAt || (emi.userId && emi.userId !== owner) || emi.lastPaidMonthKey === month)) {
        return { created: false };
      }
      if (emi) {
        const paidMonths = (emi.paidMonths ?? 0) + 1;
        await table.update(emiId, {
          paidMonths, lastPaidMonthKey: month, updatedAt: now,
          status: paidMonths >= emi.tenureMonths ? 'completed' : emi.status,
        });
      }
    }
    const { row } = await insertFinanceTransaction(tx, {
      title: input.title, amount: input.amount, type, date, accountId: account?.id ?? '',
      categoryId: category?.id ?? '', tags: input.tags, notes: input.notes, linkedEmiId: emiId,
      dedupKey,
      needsReview: Boolean(input.needsReview), isRecurring: Boolean(billId || emiId || input.tags?.includes('bill-paid')),
    }, owner);
    return { created: true, transactionId: row.id };
  });
  if (result.created) await publishExternalMutation(db, changed);
  return result;
}

export function executeUpiApproveAction(input: UpiApproveActionInput) {
  const marker = `upi_approve:${input.eventId}`;
  return recordBackgroundTransaction({
    ...input, date: normalizeIsoDate(input.todayIso), marker, tags: ['upi-auto'],
    title: input.merchant.trim() || `UPI ${input.type === 'income' ? 'Credit' : 'Expense'}`,
    notes: `${marker}${input.snippet ? ` | ${input.snippet.slice(0, 120)}` : ''}`,
  });
}

export async function executeHabitDoneAction(input: HabitActionInput): Promise<{ updated: boolean }> {
  const row = await mutateHabitCompletion(input.db, input.habitId, normalizeIsoDate(input.todayIso), input.userId, (existing) =>
    (existing?.completed || existing?.status === 'completed') && existing?.status !== 'rest' && existing?.status !== 'frozen'
      ? null : { completed: true, status: 'completed', skipped: false });
  if (row) await publishExternalMutation(input.db, ['completions']);
  return { updated: Boolean(row) };
}

export function executeBillMarkPaidAction(input: BillMarkPaidInput) {
  const date = normalizeIsoDate(input.todayIso);
  const dueMonth = input.dueDate?.slice(0, 7) || date.slice(0, 7);
  const marker = `bill_paid:${input.billId || input.emiId || input.alertId}:${dueMonth}`;
  return recordBackgroundTransaction({
    ...input, title: input.title.trim() || 'Bill Payment', type: 'expense', date, dueMonth,
    marker, notes: marker, tags: ['bill-paid'],
  });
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
