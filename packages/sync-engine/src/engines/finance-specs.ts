/* eslint-disable @typescript-eslint/no-explicit-any */
import { normalizePaydayOfMonth, parsePaydayFromNotes, upsertPaydayNoteTag } from '@habitflow/core';
import type { LocalDatabaseAdapter, StorageRecord, SyncTableName } from '@habitflow/storage';
import {
  isMissingColumnKnown,
  shouldApplyRemoteRecord,
  upsertRowsWithColumnFallback,
} from '../column-fallback';
import {
  mapAccountToLocal,
  mapAccountToRemote,
  mapBudgetToLocal,
  mapBudgetToRemote,
  mapCategoryToLocal,
  mapCategoryToRemote,
  mapCommitmentToLocal,
  mapCommitmentToRemote,
  mapDebtToLocal,
  mapDebtToRemote,
  mapEmiToLocal,
  mapEmiToRemote,
  mapInstallmentToLocal,
  mapInstallmentToRemote,
  mapNetWorthSnapshotToLocal,
  mapNetWorthSnapshotToRemote,
  mapRecurringBillToLocal,
  mapRecurringBillToRemote,
  mapRuleToLocal,
  mapRuleToRemote,
  mapSipToLocal,
  mapSipToRemote,
  mapStatementToLocal,
  mapStatementToRemote,
  mapTransactionToLocal,
  mapTransactionToRemote,
} from '../mappers/finance-mappers';
import type { SupabaseClientLike, SyncLogger } from '../types';

export interface FinanceEntitySpec {
  label: string;
  localTable: SyncTableName;
  remoteTable: string;
  trackMissingTable?: boolean;
  reportPullError?: boolean;
  catchUnexpectedError?: boolean;
  onConflict?: string;
  deleteOnTombstone?: boolean;
  toRemote: (item: any, userId: string) => Record<string, unknown>;
  toLocal: (remote: any, local: any) => StorageRecord;
  retryUpsert?: (
    supabase: SupabaseClientLike,
    payload: Record<string, unknown>,
    item: any,
    error: any
  ) => Promise<{ error: any }>;
  onAfterUpsertSuccess?: (
    supabase: SupabaseClientLike,
    payload: Record<string, unknown>,
    item: any
  ) => Promise<{ error: any }>;
  resolveLocalConflict?: (
    db: LocalDatabaseAdapter,
    remote: any,
    userId: string
  ) => Promise<StorageRecord | undefined>;
}

export async function resolveCategoryConflict(
  db: LocalDatabaseAdapter,
  remote: any
): Promise<StorageRecord | undefined> {
  if (!remote.slug) return undefined;
  const userCats = await db.financeCategories.whereEquals('userId', remote.user_id);
  const sameSlug = userCats.find((c) => c.slug === remote.slug);
  if (!sameSlug || sameSlug.id === remote.id) return undefined;

  const txs = await db.financeTransactions.whereEquals('categoryId', sameSlug.id);
  for (const tx of txs) {
    await db.financeTransactions.update(tx.id, { categoryId: remote.id });
  }
  await db.financeCategories.delete(sameSlug.id);
  return sameSlug;
}

export async function resolveAccountConflict(
  db: LocalDatabaseAdapter,
  remote: any
): Promise<StorageRecord | undefined> {
  if (!remote.name || !remote.type) return undefined;
  const userAccs = await db.financeAccounts.whereEquals('userId', remote.user_id);
  const sameDefault = userAccs.find(
    (a) => a.name === remote.name && a.type === remote.type && a.balance === 0 && !a.archived
  );
  if (!sameDefault || sameDefault.id === remote.id) return undefined;

  const txs = await db.financeTransactions.whereEquals('accountId', sameDefault.id);
  if (txs.length > 0) return undefined;

  await db.financeAccounts.delete(sameDefault.id);
  return sameDefault;
}

async function resolveStatementConflict(
  db: LocalDatabaseAdapter,
  remote: any,
  userId: string
): Promise<StorageRecord | undefined> {
  if (!remote.account_id || !remote.cycle_key) return undefined;
  const matches = await db.creditCardStatements.whereCompound(
    ['accountId', 'cycleKey'],
    [remote.account_id, remote.cycle_key]
  );
  const sameCycle = matches[0];
  if (!sameCycle || sameCycle.id === remote.id) return undefined;

  if (shouldApplyRemoteRecord(sameCycle as any, remote)) {
    const userTxs = await db.financeTransactions.whereEquals('userId', userId);
    for (const ltx of userTxs) {
      if (ltx.paidStatementId === sameCycle.id) {
        await db.financeTransactions.update(ltx.id, { paidStatementId: remote.id });
      }
    }
    await db.creditCardStatements.delete(sameCycle.id);
  }
  return sameCycle;
}

async function resolveBudgetConflict(
  db: LocalDatabaseAdapter,
  remote: any
): Promise<StorageRecord | undefined> {
  if (!remote.month_key) return undefined;
  const matches = await db.financeBudgets.whereCompound(
    ['userId', 'monthKey'],
    [remote.user_id, remote.month_key]
  );
  const sameMonth = matches[0];
  if (!sameMonth || sameMonth.id === remote.id) return undefined;
  await db.financeBudgets.delete(sameMonth.id);
  return sameMonth;
}

export function buildFinanceSpecs(logger: SyncLogger): {
  tier1: FinanceEntitySpec[];
  tier2: FinanceEntitySpec[];
  tier3: FinanceEntitySpec[];
} {
  return {
    tier1: [
      {
        label: 'Category', localTable: 'financeCategories', remoteTable: 'finance_categories',
        toRemote: mapCategoryToRemote, toLocal: (r, l) => mapCategoryToLocal(r, l) as unknown as StorageRecord,
        resolveLocalConflict: (db, r) => resolveCategoryConflict(db, r),
      },
      {
        label: 'Account', localTable: 'financeAccounts', remoteTable: 'finance_accounts',
        toRemote: mapAccountToRemote, toLocal: (r, l) => mapAccountToLocal(r, l) as unknown as StorageRecord,
        resolveLocalConflict: (db, r) => resolveAccountConflict(db, r),
      },
      {
        label: 'Commitment', localTable: 'monthlyCommitments', remoteTable: 'monthly_commitments',
        toRemote: mapCommitmentToRemote, toLocal: (r) => mapCommitmentToLocal(r) as unknown as StorageRecord,
      },
      {
        label: 'Debt', localTable: 'debtRecords', remoteTable: 'debt_records',
        toRemote: mapDebtToRemote, toLocal: (r) => mapDebtToLocal(r) as unknown as StorageRecord,
      },
    ],
    tier2: [
      {
        label: 'CreditCardStatement', localTable: 'creditCardStatements', remoteTable: 'credit_card_statements',
        trackMissingTable: true, deleteOnTombstone: true, onConflict: 'user_id,account_id,cycle_key',
        toRemote: mapStatementToRemote, toLocal: (r) => mapStatementToLocal(r) as unknown as StorageRecord,
        resolveLocalConflict: resolveStatementConflict,
      },
      {
        label: 'Installment', localTable: 'debtInstallments', remoteTable: 'debt_installments',
        toRemote: mapInstallmentToRemote, toLocal: (r) => mapInstallmentToLocal(r) as unknown as StorageRecord,
      },
      {
        label: 'EMI', localTable: 'emiTrackers', remoteTable: 'emi_trackers',
        toRemote: mapEmiToRemote, toLocal: (r) => mapEmiToLocal(r) as unknown as StorageRecord,
      },
      {
        label: 'SIP plan', localTable: 'financeSipPlans', remoteTable: 'finance_sip_plans',
        reportPullError: true, catchUnexpectedError: true,
        toRemote: mapSipToRemote, toLocal: (r) => mapSipToLocal(r) as unknown as StorageRecord,
      },
      {
        label: 'Budget', localTable: 'financeBudgets', remoteTable: 'finance_budgets',
        deleteOnTombstone: true, onConflict: 'user_id,month_key',
        toRemote: mapBudgetToRemote, toLocal: (r, l) => mapBudgetToLocal(r, l) as unknown as StorageRecord,
        resolveLocalConflict: (db, r) => resolveBudgetConflict(db, r),
        onAfterUpsertSuccess: async (sb, payload, budget) => {
          const payday = normalizePaydayOfMonth(budget.paydayOfMonth);
          if (payday === undefined || !isMissingColumnKnown('finance_budgets', 'payday_of_month')) {
            return { error: null };
          }
          if (parsePaydayFromNotes(payload.notes as string | undefined)) return { error: null };
          return upsertRowsWithColumnFallback(
            sb,
            'finance_budgets',
            {
              ...payload,
              notes: upsertPaydayNoteTag(budget.notes, payday),
              generation_counter: (budget.generationCounter || 1) + 1,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,month_key', logger }
          );
        },
      },
    ],
    tier3: [
      {
        label: 'Transaction', localTable: 'financeTransactions', remoteTable: 'finance_transactions',
        deleteOnTombstone: true,
        toRemote: mapTransactionToRemote, toLocal: (r, l) => mapTransactionToLocal(r, l) as unknown as StorageRecord,
        retryUpsert: async (sb, payload, _tx, error) => {
          if (error?.code !== '23503') return { error };
          return upsertRowsWithColumnFallback(
            sb,
            'finance_transactions',
            {
              ...payload,
              linked_commitment_id: null, commitment_contribution_type: null,
              linked_debt_id: null, linked_debt_installment_id: null,
              linked_emi_id: null, linked_sip_id: null, linked_goal_id: null,
              paid_statement_id: null,
            },
            { logger }
          );
        },
      },
      {
        label: 'Rule', localTable: 'financeCategorizationRules', remoteTable: 'finance_categorization_rules',
        reportPullError: true, catchUnexpectedError: true,
        toRemote: mapRuleToRemote, toLocal: (r) => mapRuleToLocal(r) as unknown as StorageRecord,
      },
      {
        label: 'Recurring bill', localTable: 'financeRecurringBills', remoteTable: 'finance_recurring_bills',
        reportPullError: true, catchUnexpectedError: true,
        toRemote: mapRecurringBillToRemote, toLocal: (r) => mapRecurringBillToLocal(r) as unknown as StorageRecord,
      },
      {
        label: 'Net worth snapshot', localTable: 'financeNetWorthSnapshots', remoteTable: 'finance_net_worth_snapshots',
        trackMissingTable: true, reportPullError: true, catchUnexpectedError: true,
        onConflict: 'user_id,month_key',
        toRemote: mapNetWorthSnapshotToRemote, toLocal: (r) => mapNetWorthSnapshotToLocal(r) as unknown as StorageRecord,
      },
    ],
  };
}
