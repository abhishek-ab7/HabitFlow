import {
  findFriendSplitDebtCategory,
  findMatchingFriendSplitDebt,
  formatINR,
  formatUserSplitNotes,
  generateUuid,
  normalizeFriendSplitEntries,
  roundSplitAmount,
  type DebtRecord,
  type FinanceTransaction,
  type FinanceTransactionFormData,
  type FriendSplitEntryInput,
  type NormalizedFriendSplitEntry,
} from '@habitflow/core';
import type { FinanceStoreState, SplitTransactionWithFriendParams, SplitTransactionWithFriendResult } from './finance-store-types';

async function createFriendLentSplitTx(params: {
  get: () => FinanceStoreState;
  txData: FinanceTransactionFormData;
  cleanFriendName: string;
  amount: number;
  splitGroupId: string;
  debtCatId: string;
}): Promise<FinanceTransaction> {
  const { get, txData, cleanFriendName, amount, splitGroupId, debtCatId } = params;
  return get().createTransaction({
    title: `${cleanFriendName}'s Share: ${txData.title}`,
    amount,
    type: 'expense',
    categoryId: debtCatId,
    subcategory: 'Friend Split',
    accountId: txData.accountId,
    date: txData.date,
    notes: `Friend split portion for ${cleanFriendName} · ${txData.title}`,
    tags: Array.from(
      new Set([...(txData.tags || []), 'split', cleanFriendName.toLowerCase(), 'friend-share'])
    ),
    splitGroupId,
  });
}

async function createOrTopUpLentDebt(params: {
  get: () => FinanceStoreState;
  txData: FinanceTransactionFormData;
  entry: NormalizedFriendSplitEntry;
  amount: number;
  existingDebt: DebtRecord | undefined;
}): Promise<DebtRecord> {
  const { get, txData, entry, amount, existingDebt } = params;
  if (existingDebt?.direction === 'lent') {
    const nextPrincipal = roundSplitAmount(existingDebt.principalAmount + amount);
    const nextRemaining = roundSplitAmount(Math.max(0, nextPrincipal - existingDebt.totalRepaidAmount));
    const prefix = existingDebt.notes ? `${existingDebt.notes} | ` : '';
    const updated = await get().updateDebtRecord(existingDebt.id, {
      principalAmount: nextPrincipal,
      remainingAmount: nextRemaining,
      status: 'active',
      notes: `${prefix}Top-up +${formatINR(amount)}: Split: ${txData.title} (${txData.date})`,
    });
    return updated || existingDebt;
  }

  return get().createDebtRecord({
    personName: entry.cleanFriendName,
    direction: 'lent',
    title: `Everyday Split: ${txData.title}`,
    principalAmount: amount,
    totalRepaidAmount: 0,
    remainingAmount: amount,
    startDate: txData.date,
    repaymentSchedule: 'flexible',
    status: 'active',
    bucketType: entry.bucketType,
    color: '#10b981',
    notes: `Created from split expense "${txData.title}" on ${txData.date}`,
  });
}

async function handleBorrowedDebtOffset(params: {
  get: () => FinanceStoreState;
  txData: FinanceTransactionFormData;
  entry: NormalizedFriendSplitEntry;
  splitGroupId: string;
  debtCatId: string;
  existingDebt: DebtRecord;
}): Promise<{ friendTxs: FinanceTransaction[]; debtRecord: DebtRecord }> {
  const { get, txData, entry, splitGroupId, debtCatId, existingDebt } = params;
  const offsetAmount = roundSplitAmount(Math.min(existingDebt.remainingAmount, entry.roundedShare));
  const excessLent = roundSplitAmount(entry.roundedShare - offsetAmount);
  const friendTxs: FinanceTransaction[] = [];
  let debtRecord: DebtRecord | undefined;

  if (offsetAmount > 0) {
    const newRepaid = roundSplitAmount(existingDebt.totalRepaidAmount + offsetAmount);
    const newRemaining = roundSplitAmount(Math.max(0, existingDebt.principalAmount - newRepaid));
    const installmentId = generateUuid();
    const offsetTx = await get().createTransaction({
      title: `Debt Installment Paid to ${existingDebt.personName}`,
      amount: offsetAmount,
      type: 'expense',
      categoryId: debtCatId,
      subcategory: 'Friend Debt Repayment',
      accountId: txData.accountId,
      date: txData.date,
      notes: `Repayment via split: ${txData.title}`,
      tags: Array.from(new Set(['debt-installment', entry.friendLower, 'split'])),
      linkedDebtId: existingDebt.id,
      linkedDebtInstallmentId: installmentId,
      splitGroupId,
    });
    friendTxs.push(offsetTx);

    await get().createDebtInstallment({
      id: installmentId,
      debtId: existingDebt.id,
      amount: offsetAmount,
      date: txData.date,
      monthKey: txData.date.slice(0, 7),
      paymentMethod: 'offset_expense',
      transactionId: offsetTx.id,
      note: `Repayment via split: ${txData.title}`,
      balanceAfterPayment: newRemaining,
    });

    debtRecord =
      (await get().updateDebtRecord(existingDebt.id, {
        totalRepaidAmount: newRepaid,
        remainingAmount: newRemaining,
        status: newRemaining <= 0 ? 'settled' : 'active',
        paidInstallments: existingDebt.isEmi
          ? (existingDebt.paidInstallments || 0) + 1
          : existingDebt.paidInstallments,
      })) || existingDebt;
  }

  if (excessLent > 0) {
    const excessTx = await createFriendLentSplitTx({
      get,
      txData,
      cleanFriendName: entry.cleanFriendName,
      amount: excessLent,
      splitGroupId,
      debtCatId,
    });
    friendTxs.push(excessTx);

    const activeLent = get().debtRecords.find(
      (d) =>
        d.bucketType === entry.bucketType &&
        d.status === 'active' &&
        d.direction === 'lent' &&
        d.personName.trim().toLowerCase() === entry.friendLower
    );
    debtRecord = await createOrTopUpLentDebt({
      get,
      txData,
      entry,
      amount: excessLent,
      existingDebt: activeLent,
    });
  }

  return { friendTxs, debtRecord: debtRecord || existingDebt };
}

async function handleFriendSplitDebtLeg(params: {
  get: () => FinanceStoreState;
  txData: FinanceTransactionFormData;
  entry: NormalizedFriendSplitEntry;
  splitGroupId: string;
  debtCatId: string;
}): Promise<{ friendTxs: FinanceTransaction[]; debtRecord: DebtRecord }> {
  const { get, txData, entry, splitGroupId, debtCatId } = params;
  const existingDebt = findMatchingFriendSplitDebt(
    get().debtRecords,
    entry.cleanFriendName,
    entry.bucketType,
    entry.existingDebtId
  );

  if (existingDebt?.direction === 'borrowed' && existingDebt.remainingAmount > 0) {
    return handleBorrowedDebtOffset({
      get,
      txData,
      entry,
      splitGroupId,
      debtCatId,
      existingDebt,
    });
  }

  const friendTx = await createFriendLentSplitTx({
    get,
    txData,
    cleanFriendName: entry.cleanFriendName,
    amount: entry.roundedShare,
    splitGroupId,
    debtCatId,
  });

  const debtRecord = await createOrTopUpLentDebt({
    get,
    txData,
    entry,
    amount: entry.roundedShare,
    existingDebt,
  });

  return { friendTxs: [friendTx], debtRecord };
}

export async function splitTransactionWithFriendInStore(
  get: () => FinanceStoreState,
  params: SplitTransactionWithFriendParams
): Promise<SplitTransactionWithFriendResult> {
  const initialState = get();
  const { txData } = params;
  const totalOutflow = roundSplitAmount(Math.max(0, Number(txData.amount) || 0));
  const rawEntries: FriendSplitEntryInput[] =
    'splits' in params && Array.isArray(params.splits)
      ? params.splits
      : [
          {
            friendName: params.friendName ?? '',
            friendShareAmount: params.friendShareAmount ?? 0,
            existingDebtId: params.existingDebtId,
          },
        ];
  const isMulti = 'splits' in params && Array.isArray(params.splits);

  const entries = normalizeFriendSplitEntries({
    rawEntries,
    isMulti,
    totalOutflow,
    debtRecords: initialState.debtRecords,
    existingDebtId: params.existingDebtId,
  });

  const totalFriendPortion = roundSplitAmount(entries.reduce((sum, e) => sum + e.roundedShare, 0));
  const roundedMyShare = roundSplitAmount(Math.max(0, totalOutflow - totalFriendPortion));
  const splitGroupId = generateUuid();
  const debtCatId = findFriendSplitDebtCategory(initialState.categories)?.id || txData.categoryId;

  const createdTransactions: FinanceTransaction[] = [];
  const debts: DebtRecord[] = [];

  const userTx =
    roundedMyShare > 0 || totalFriendPortion === 0
      ? await get().createTransaction({
          ...txData,
          amount: roundedMyShare,
          splitGroupId,
          notes: formatUserSplitNotes(txData.notes, entries, roundedMyShare),
          tags: Array.from(
            new Set([...(txData.tags || []), 'split', ...entries.map((e) => e.friendLower)])
          ),
        })
      : undefined;
  if (userTx) createdTransactions.push(userTx);

  for (const entry of entries) {
    if (entry.roundedShare <= 0) {
      const existingDebt = findMatchingFriendSplitDebt(
        get().debtRecords,
        entry.cleanFriendName,
        entry.bucketType,
        entry.existingDebtId
      );
      const debt =
        existingDebt ||
        (await get().createDebtRecord({
          personName: entry.cleanFriendName,
          direction: 'lent',
          title: `Everyday Split: ${txData.title}`,
          principalAmount: 0,
          totalRepaidAmount: 0,
          remainingAmount: 0,
          startDate: txData.date,
          repaymentSchedule: 'flexible',
          status: 'active',
          bucketType: entry.bucketType,
          color: '#10b981',
        }));
      debts.push(debt);
      continue;
    }

    const legResult = await handleFriendSplitDebtLeg({
      get,
      txData,
      entry,
      splitGroupId,
      debtCatId,
    });
    createdTransactions.push(...legResult.friendTxs);
    debts.push(legResult.debtRecord);
  }

  return {
    transaction: (userTx || createdTransactions[0])!,
    debt: debts[0],
    debts,
    transactions: createdTransactions,
  };
}
