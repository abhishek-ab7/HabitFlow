import type {
  DebtBucketType,
  DebtRecord,
  FinanceCategory,
  FinanceTransaction,
  FinanceTransactionFormData,
} from '@/lib/types';
import {
  registerInFlightSplitGroup,
  unregisterInFlightSplitGroup,
} from '@/lib/finance/split-repair-migration';
import { formatINR, resolveCurrentUserId, type FinanceStore } from '../helpers';

export interface FriendSplitEntryInput {
  friendName: string;
  friendShareAmount: number;
  existingDebtId?: string;
  bucketType?: DebtBucketType;
}

export type SplitTransactionWithFriendParams =
  | {
      txData: FinanceTransactionFormData;
      friendName: string;
      friendShareAmount: number;
      existingDebtId?: string;
      splits?: never;
    }
  | {
      txData: FinanceTransactionFormData;
      splits: FriendSplitEntryInput[];
      existingDebtId?: string;
      friendName?: never;
      friendShareAmount?: never;
    };

interface NormalizedFriendSplitEntry {
  cleanFriendName: string;
  friendLower: string;
  roundedShare: number;
  existingDebtId?: string;
  bucketType: DebtBucketType;
}

function roundTwo(val: number): number {
  return Math.round(val * 100) / 100;
}

function findDebtCategory(categories: FinanceCategory[]): FinanceCategory {
  return (
    categories.find((c) => c.slug === 'emis-debt-repayment') ||
    categories.find(
      (c) => c.name.toLowerCase().includes('debt') || c.name.toLowerCase().includes('emi')
    ) ||
    categories[0]
  );
}

function findMatchingFriendDebt(
  debtRecords: DebtRecord[],
  cleanFriendName: string,
  bucketType: DebtBucketType,
  existingDebtId?: string
): DebtRecord | undefined {
  if (existingDebtId) return debtRecords.find((d) => d.id === existingDebtId);
  const target = cleanFriendName.toLowerCase();
  return debtRecords.find(
    (d) =>
      d.bucketType === bucketType &&
      d.status === 'active' &&
      d.personName.trim().toLowerCase() === target
  );
}

function normalizeFriendSplitEntries(
  params: SplitTransactionWithFriendParams,
  totalOutflow: number,
  debtRecords: DebtRecord[]
): NormalizedFriendSplitEntry[] {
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
  if (rawEntries.length === 0) {
    throw new Error('Add at least one friend to split with.');
  }
  const topLevelDebt = params.existingDebtId
    ? debtRecords.find((d) => d.id === params.existingDebtId)
    : undefined;
  const topLevelPersonLower = topLevelDebt?.personName.trim().toLowerCase();

  const seenNames = new Set<string>();
  const normalized: NormalizedFriendSplitEntry[] = [];

  for (const raw of rawEntries) {
    const cleanFriendName = String(raw.friendName || '').trim();
    if (!cleanFriendName) throw new Error('Friend name is required for split.');
    const friendLower = cleanFriendName.toLowerCase();
    if (seenNames.has(friendLower)) {
      throw new Error(`Duplicate friend in split: ${cleanFriendName}`);
    }
    seenNames.add(friendLower);

    const numericShare = Number(raw.friendShareAmount);
    if (!Number.isFinite(numericShare) || numericShare < 0) {
      throw new Error(`Invalid split share for ${cleanFriendName}.`);
    }

    const matchedTopDebtId =
      !isMulti || (topLevelPersonLower && topLevelPersonLower === friendLower)
        ? params.existingDebtId
        : undefined;

    normalized.push({
      cleanFriendName,
      friendLower,
      roundedShare: roundTwo(numericShare),
      existingDebtId: raw.existingDebtId || matchedTopDebtId,
      bucketType: raw.bucketType || 'everyday_split',
    });
  }

  const totalFriendPortion = roundTwo(normalized.reduce((sum, e) => sum + e.roundedShare, 0));
  if (totalFriendPortion - totalOutflow > 0.001) {
    throw new Error(
      `Friends' shares (${formatINR(totalFriendPortion)}) exceed total amount (${formatINR(totalOutflow)}).`
    );
  }

  return normalized;
}

async function createFriendLentSplitTx(params: {
  getState: () => FinanceStore;
  txData: FinanceTransactionFormData;
  cleanFriendName: string;
  roundedFriendPortion: number;
  splitGroupId: string;
  debtCatId: string;
}): Promise<FinanceTransaction> {
  const { getState, txData, cleanFriendName, roundedFriendPortion, splitGroupId, debtCatId } = params;
  return getState().addTransaction({
    title: `${cleanFriendName}'s Share: ${txData.title}`,
    amount: roundedFriendPortion,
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
  getState: () => FinanceStore;
  txData: FinanceTransactionFormData;
  entry: NormalizedFriendSplitEntry;
  amount: number;
  existingDebt: DebtRecord | undefined;
}): Promise<DebtRecord> {
  const { getState, txData, entry, amount, existingDebt } = params;
  if (existingDebt?.direction === 'lent') {
    await getState().topUpDebt(
      existingDebt.id,
      amount,
      `Split: ${txData.title} (${txData.date})`
    );
    return getState().debtRecords.find((d) => d.id === existingDebt.id) || existingDebt;
  }

  return getState().addDebtRecord({
    personName: entry.cleanFriendName,
    direction: 'lent',
    title: `Everyday Split: ${txData.title}`,
    principalAmount: amount,
    startDate: txData.date,
    repaymentSchedule: 'flexible',
    bucketType: entry.bucketType,
    color: '#10b981',
    notes: `Created from split expense "${txData.title}" on ${txData.date}`,
  });
}

async function handleBorrowedDebtOffset(params: {
  getState: () => FinanceStore;
  txData: FinanceTransactionFormData;
  entry: NormalizedFriendSplitEntry;
  splitGroupId: string;
  debtCatId: string;
  existingDebt: DebtRecord;
}): Promise<{ friendTxs: FinanceTransaction[]; debtRecord: DebtRecord }> {
  const { getState, txData, entry, splitGroupId, debtCatId, existingDebt } = params;
  const offsetAmount = roundTwo(Math.min(existingDebt.remainingAmount, entry.roundedShare));
  const excessLent = roundTwo(entry.roundedShare - offsetAmount);
  const friendTxs: FinanceTransaction[] = [];
  let debtRecord: DebtRecord | undefined;

  if (offsetAmount > 0) {
    const installment = await getState().recordDebtInstallment({
      debtId: existingDebt.id,
      amount: offsetAmount,
      date: txData.date,
      accountId: txData.accountId,
      paymentMethod: 'offset_expense',
      note: `Repayment via split: ${txData.title}`,
      splitGroupId,
    });
    debtRecord = getState().debtRecords.find((d) => d.id === existingDebt.id);
    const installmentTx = installment?.transactionId
      ? getState().transactions.find((t) => t.id === installment.transactionId)
      : undefined;
    if (installmentTx) friendTxs.push(installmentTx);
  }

  if (excessLent > 0) {
    const excessTx = await createFriendLentSplitTx({
      getState,
      txData,
      cleanFriendName: entry.cleanFriendName,
      roundedFriendPortion: excessLent,
      splitGroupId,
      debtCatId,
    });
    friendTxs.push(excessTx);
    const activeLent = getState().debtRecords.find(
      (d) =>
        d.bucketType === entry.bucketType &&
        d.status === 'active' &&
        d.direction === 'lent' &&
        d.personName.trim().toLowerCase() === entry.friendLower
    );
    debtRecord = await createOrTopUpLentDebt({
      getState,
      txData,
      entry,
      amount: excessLent,
      existingDebt: activeLent,
    });
  }

  return { friendTxs, debtRecord: debtRecord || existingDebt };
}

async function handleFriendSplitDebtLeg(params: {
  getState: () => FinanceStore;
  txData: FinanceTransactionFormData;
  entry: NormalizedFriendSplitEntry;
  splitGroupId: string;
  debtCatId: string;
}): Promise<{ friendTxs: FinanceTransaction[]; debtRecord: DebtRecord }> {
  const { getState, txData, entry, splitGroupId, debtCatId } = params;
  const existingDebt = findMatchingFriendDebt(
    getState().debtRecords,
    entry.cleanFriendName,
    entry.bucketType,
    entry.existingDebtId
  );

  if (existingDebt?.direction === 'borrowed' && existingDebt.remainingAmount > 0) {
    return handleBorrowedDebtOffset({
      getState,
      txData,
      entry,
      splitGroupId,
      debtCatId,
      existingDebt,
    });
  }

  const friendTx = await createFriendLentSplitTx({
    getState,
    txData,
    cleanFriendName: entry.cleanFriendName,
    roundedFriendPortion: entry.roundedShare,
    splitGroupId,
    debtCatId,
  });

  const debtRecord = await createOrTopUpLentDebt({
    getState,
    txData,
    entry,
    amount: entry.roundedShare,
    existingDebt,
  });

  return { friendTxs: [friendTx], debtRecord };
}

function formatUserSplitNotes(
  txData: FinanceTransactionFormData,
  entries: NormalizedFriendSplitEntry[],
  roundedMyShare: number
): string {
  const prefix = txData.notes ? `${txData.notes} · ` : '';
  if (entries.length === 1) {
    const single = entries[0];
    return `${prefix}Split with ${single.cleanFriendName} (Your share: ${formatINR(
      roundedMyShare
    )}, ${single.cleanFriendName} owes: ${formatINR(single.roundedShare)})`;
  }
  const names = entries.map((e) => e.cleanFriendName).join(', ');
  const shares = entries.map((e) => `${e.cleanFriendName} owes: ${formatINR(e.roundedShare)}`).join(', ');
  return `${prefix}Split with ${names} (Your share: ${formatINR(roundedMyShare)}, ${shares})`;
}

async function createUserShareLeg(params: {
  getState: () => FinanceStore;
  txData: FinanceTransactionFormData;
  entries: NormalizedFriendSplitEntry[];
  roundedMyShare: number;
  splitGroupId: string;
}): Promise<FinanceTransaction> {
  const { getState, txData, entries, roundedMyShare, splitGroupId } = params;
  return getState().addTransaction({
    ...txData,
    amount: roundedMyShare,
    splitGroupId,
    notes: formatUserSplitNotes(txData, entries, roundedMyShare),
    tags: Array.from(
      new Set([...(txData.tags || []), 'split', ...entries.map((e) => e.friendLower)])
    ),
  });
}

async function ensureZeroPortionDebt(
  getState: () => FinanceStore,
  txData: FinanceTransactionFormData,
  entry: NormalizedFriendSplitEntry,
  debtRecord: DebtRecord | undefined
): Promise<DebtRecord> {
  if (debtRecord) return debtRecord;
  return getState().addDebtRecord({
    personName: entry.cleanFriendName,
    direction: 'lent',
    title: `Everyday Split: ${txData.title}`,
    principalAmount: 0,
    startDate: txData.date,
    repaymentSchedule: 'flexible',
    bucketType: entry.bucketType,
    color: '#10b981',
  });
}

async function executeSplitLegs(params: {
  getState: () => FinanceStore;
  txData: FinanceTransactionFormData;
  entries: NormalizedFriendSplitEntry[];
  roundedMyShare: number;
  totalFriendPortion: number;
  splitGroupId: string;
  debtCatId: string;
}): Promise<{
  primaryTx: FinanceTransaction;
  debts: DebtRecord[];
  transactions: FinanceTransaction[];
}> {
  const {
    getState,
    txData,
    entries,
    roundedMyShare,
    totalFriendPortion,
    splitGroupId,
    debtCatId,
  } = params;

  const createdTransactions: FinanceTransaction[] = [];
  const debts: DebtRecord[] = [];

  const userTx =
    roundedMyShare > 0 || totalFriendPortion === 0
      ? await createUserShareLeg({
          getState,
          txData,
          entries,
          roundedMyShare,
          splitGroupId,
        })
      : undefined;
  if (userTx) createdTransactions.push(userTx);

  for (const entry of entries) {
    if (entry.roundedShare <= 0) {
      const existingDebt = findMatchingFriendDebt(
        getState().debtRecords,
        entry.cleanFriendName,
        entry.bucketType,
        entry.existingDebtId
      );
      const debt = await ensureZeroPortionDebt(getState, txData, entry, existingDebt);
      debts.push(debt);
      continue;
    }

    const legResult = await handleFriendSplitDebtLeg({
      getState,
      txData,
      entry,
      splitGroupId,
      debtCatId,
    });
    createdTransactions.push(...legResult.friendTxs);
    debts.push(legResult.debtRecord);
  }

  return {
    primaryTx: (userTx || createdTransactions[0])!,
    debts,
    transactions: createdTransactions,
  };
}

export async function splitTransactionWithFriendImpl(
  stateOrGet: FinanceStore | (() => FinanceStore),
  params: SplitTransactionWithFriendParams
): Promise<{
  transaction: FinanceTransaction;
  debt: DebtRecord;
  debts: DebtRecord[];
  transactions: FinanceTransaction[];
}> {
  const getState = typeof stateOrGet === 'function' ? stateOrGet : () => stateOrGet;
  const initialState = getState();
  const { txData } = params;
  const userId = await resolveCurrentUserId(undefined, initialState.currentUserId);
  const totalOutflow = roundTwo(Math.max(0, Number(txData.amount) || 0));
  const entries = normalizeFriendSplitEntries(params, totalOutflow, initialState.debtRecords);
  const totalFriendPortion = roundTwo(entries.reduce((sum, e) => sum + e.roundedShare, 0));
  const roundedMyShare = roundTwo(Math.max(0, totalOutflow - totalFriendPortion));
  const splitGroupId = crypto.randomUUID();

  const debtCat = findDebtCategory(initialState.categories);
  registerInFlightSplitGroup(splitGroupId);
  let primaryTx: FinanceTransaction;
  let debts: DebtRecord[];
  let transactions: FinanceTransaction[];
  try {
    const result = await executeSplitLegs({
      getState,
      txData,
      entries,
      roundedMyShare,
      totalFriendPortion,
      splitGroupId,
      debtCatId: debtCat.id,
    });
    primaryTx = result.primaryTx;
    debts = result.debts;
    transactions = result.transactions;
  } finally {
    unregisterInFlightSplitGroup(splitGroupId);
  }

  await getState().loadFinanceData(userId);
  const account = getState().accounts.find((a) => a.id === txData.accountId);
  if (account?.type === 'credit_card') await getState().syncCardStatements(account.id);

  return {
    transaction: primaryTx,
    debt: debts[0],
    debts,
    transactions,
  };
}
