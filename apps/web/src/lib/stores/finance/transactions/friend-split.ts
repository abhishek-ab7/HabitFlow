'use client';

import { applyFriendSplitToState, commitFriendSplit } from '@habitflow/controllers';
import type { FriendSplitRequest } from '@habitflow/core';
import { createDexieDatabaseAdapter } from '@habitflow/storage';
import type { StoreApi } from 'zustand';
import { db } from '@/lib/db';
import { CrossDomainActionMediator } from '../../mediator';
import { notifyFinanceSync, resolveCurrentUserId, type FinanceStore } from '../helpers';
import { notifyBudgetThresholdIfExceeded } from './tx-helpers';

export async function splitTransactionWithFriendImpl(
  set: StoreApi<FinanceStore>['setState'],
  get: () => FinanceStore,
  request: FriendSplitRequest
) {
  const userId = await resolveCurrentUserId(undefined, get().currentUserId);
  const result = await commitFriendSplit(createDexieDatabaseAdapter(db), userId, request);
  if (get().currentUserId && get().currentUserId !== userId) return result;
  set((state) => applyFriendSplitToState(state, result));
  notifyFinanceSync();
  await get().recordCurrentNetWorthSnapshot(result.transaction.monthKey);
  for (const tx of result.transactions) {
    const category = get().categories.find((c) => c.id === tx.categoryId);
    notifyBudgetThresholdIfExceeded({
      cat: category,
      transactions: get().transactions,
      monthKey: tx.monthKey,
    });
    const settled =
      tx.linkedDebtInstallmentId &&
      result.debtWrites.some((d) => d.id === tx.linkedDebtId && d.status === 'settled');
    await CrossDomainActionMediator.onFinanceEvent({
      type: settled ? 'COMMITMENT_SETTLED' : 'EXPENSE_LOGGED',
      date: tx.date,
      amount: tx.amount,
      transaction: tx,
      category,
      skipAutoDietBridge: request.txData.skipAutoDietBridge,
    }).catch(() => undefined);
  }
  return result;
}
