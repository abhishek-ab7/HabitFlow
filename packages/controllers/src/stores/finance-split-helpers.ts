import {
  generateUuid,
  getLocalIsoDate,
  getNowIso,
  planFriendSplit,
  planSplitCardStatement,
  roundSplitAmount,
  type CreditCardStatement,
  type DebtInstallment,
  type DebtRecord,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceTransaction,
  type FriendSplitRequest,
} from '@habitflow/core';
import type { LocalDatabaseAdapter } from '@habitflow/storage';
import type { StoreApi } from 'zustand';
import { getControllersRuntime, resolveRuntimeUserId } from '../runtime';
import { applyTransactionBalance } from '../vault-mutations';
import type { FinanceStoreState } from './finance-store-types';

export async function commitFriendSplit(
  db: LocalDatabaseAdapter,
  userId: string,
  request: FriendSplitRequest
) {
  const tables = [
    'financeAccounts',
    'financeCategories',
    'financeTransactions',
    'debtRecords',
    'debtInstallments',
    'creditCardStatements',
  ] as const;
  return db.transaction(tables, async (tx) => {
    const now = getNowIso();
    const [account, debtRecords, categories] = await Promise.all([
      tx.getTable<FinanceAccount>('financeAccounts').get(request.txData.accountId),
      tx.getTable<DebtRecord>('debtRecords').getActive(userId),
      tx.getTable<FinanceCategory>('financeCategories').getActive(userId),
    ]);
    if (account && (account.deletedAt || (account.userId && account.userId !== userId))) {
      throw new Error('The selected account is unavailable.');
    }
    const plan = planFriendSplit(request, {
      account,
      debtRecords,
      categories,
      userId,
      now,
      newId: generateUuid,
    });
    const transactionTable = tx.getTable<FinanceTransaction>('financeTransactions');
    await tx.getTable<DebtRecord>('debtRecords').bulkPut(plan.debtWrites);
    await tx.getTable<DebtInstallment>('debtInstallments').bulkAdd(plan.installments);
    await transactionTable.bulkAdd(plan.transactions);
    const accounts = await applyTransactionBalance(tx, {
      ...plan.transaction,
      amount: roundSplitAmount(request.txData.amount),
    });
    let statement: CreditCardStatement | undefined;
    if (account?.type === 'credit_card') {
      const statementTable = tx.getTable<CreditCardStatement>('creditCardStatements');
      const [charges, payments, statements] = await Promise.all([
        transactionTable.whereEquals('accountId', account.id),
        transactionTable.whereEquals('toAccountId', account.id),
        statementTable.whereEquals('accountId', account.id),
      ]);
      const transactions = [...charges, ...payments.filter((p) => p.accountId !== account.id)];
      statement = planSplitCardStatement(account, transactions, statements, getLocalIsoDate(), now);
      if (statement) await statementTable.put(statement);
    }
    return { ...plan, accounts, statement };
  });
}

type CommittedSplit = Awaited<ReturnType<typeof commitFriendSplit>>;
function mergeRows<T extends { id: string }>(rows: T[], writes: T[]): T[] {
  if (!writes.length) return rows;
  const changes = new Map(writes.map((row) => [row.id, row]));
  return [
    ...writes.filter((row) => !rows.some((old) => old.id === row.id)),
    ...rows.map((row) => changes.get(row.id) ?? row),
  ];
}

export function applyFriendSplitToState(
  state: Pick<
    FinanceStoreState,
    'accounts' | 'transactions' | 'debtRecords' | 'debtInstallments' | 'creditCardStatements'
  >,
  result: CommittedSplit
) {
  return {
    accounts: mergeRows(state.accounts, result.accounts),
    transactions: mergeRows(state.transactions, result.transactions).sort((a, b) =>
      b.date.localeCompare(a.date)
    ),
    debtRecords: mergeRows(state.debtRecords, result.debtWrites),
    debtInstallments: mergeRows(state.debtInstallments, result.installments),
    creditCardStatements: mergeRows(state.creditCardStatements, result.statement ? [result.statement] : []),
  };
}

export async function splitTransactionWithFriendInStore(
  set: StoreApi<FinanceStoreState>['setState'],
  request: FriendSplitRequest
) {
  const userId = resolveRuntimeUserId();
  const result = await commitFriendSplit(getControllersRuntime().db, userId, request);
  if (resolveRuntimeUserId() === userId) set((state) => applyFriendSplitToState(state, result));
  return result;
}
