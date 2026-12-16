import {
  generateUuid, getNowIso, type FinanceAccount, type FinanceTransaction,
  type FinanceTransactionFormData, type HabitCompletion,
} from '@habitflow/core';
import type { LocalDatabaseAdapter, SyncTableName } from '@habitflow/storage';

export async function markDeleted(db: LocalDatabaseAdapter, table: SyncTableName, ids: readonly string[]): Promise<void> {
  const now = getNowIso();
  const stamp = table === 'tasks' ? { updated_at: now } : { updatedAt: now };
  for (const id of ids) await db.getTable(table).update(id, { deletedAt: now, ...stamp });
}

/** Resolve same-day edits against the persisted row, including widget and notification writes. */
export async function mutateHabitCompletion(
  db: LocalDatabaseAdapter, habitId: string, date: string, userId: string | null | undefined,
  change: (existing?: HabitCompletion) => Partial<HabitCompletion> | null
) {
  return db.transaction(['habits', 'completions'], async (tx) => {
    const habit = await tx.habits.get(habitId);
    if (!habit || habit.deletedAt || (userId && habit.userId && habit.userId !== userId)) {
      return undefined;
    }
    const owner = userId || String(habit.userId || 'local-user');
    const table = tx.getTable<HabitCompletion>('completions');
    const existing = (await table.whereCompound(['habitId', 'date'], [habitId, date]))
      .find((row) => !('deletedAt' in row && row.deletedAt) && (!row.userId || row.userId === owner));
    const patch = change(existing);
    if (!patch) return undefined;
    const now = getNowIso();
    const next: HabitCompletion = {
      id: existing?.id ?? generateUuid(), userId: owner, habitId, date, completed: false,
      createdAt: now, ...existing, ...patch, updatedAt: now,
    };
    if (existing) await table.update(existing.id, { ...patch, updatedAt: now });
    else await table.add(next);
    return next;
  });
}

export async function applyTransactionBalance(
  tx: LocalDatabaseAdapter, transaction: FinanceTransaction, direction: 1 | -1 = 1
): Promise<FinanceAccount[]> {
  const table = tx.getTable<FinanceAccount>('financeAccounts');
  const accounts: FinanceAccount[] = [];
  async function adjust(id: string | undefined, amount: number) {
    if (!id || !amount) return;
    const account = await table.get(id);
    if (!account || account.deletedAt || (account.userId && account.userId !== transaction.userId)) return;
    const changes = { balance: Number(account.balance ?? 0) + direction * amount, updatedAt: getNowIso() };
    await table.update(id, changes);
    accounts.push({ ...account, ...changes });
  }
  await adjust(transaction.accountId, transaction.type === 'income' ? transaction.amount : -transaction.amount);
  if (transaction.type === 'transfer') await adjust(transaction.toAccountId, transaction.amount);
  return accounts;
}

/** Called inside the transaction that also owns optional bill/debt legs. */
export async function insertFinanceTransaction(
  tx: LocalDatabaseAdapter, data: FinanceTransactionFormData, userId: string
) {
  const now = getNowIso();
  const date = data.date.slice(0, 10);
  const row: FinanceTransaction = {
    ...data, date, id: generateUuid(), userId, monthKey: date.slice(0, 7),
    tags: data.tags ?? [], isRecurring: Boolean(data.isRecurring), deletedAt: null,
    createdAt: now, updatedAt: now,
  };
  await tx.getTable<FinanceTransaction>('financeTransactions').add(row);
  const accounts = await applyTransactionBalance(tx, row);
  return { row, accounts };
}
