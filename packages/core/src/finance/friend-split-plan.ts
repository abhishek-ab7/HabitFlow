import type {
  CreditCardStatement,
  DebtInstallment,
  DebtRecord,
  FinanceAccount,
  FinanceTransaction,
  FinanceTransactionFormData,
} from '../types';
import {
  computeCreditCardSummary,
  resolveCardBillingConfig,
  resolveTransactionCycle,
} from './credit-card-cycles';
import { formatINR } from './format-helpers';
import {
  findFriendSplitDebtCategory,
  formatUserSplitNotes,
  normalizeFriendSplitEntries,
  roundSplitAmount,
  type FriendSplitEntryInput,
  type FriendSplitCategoryCandidate,
} from './friend-split-helpers';

export type FriendSplitRequest = { txData: FinanceTransactionFormData; existingDebtId?: string } & (
  | { splits: FriendSplitEntryInput[]; friendName?: never; friendShareAmount?: never }
  | { splits?: never; friendName: string; friendShareAmount: number }
);

interface SplitContext {
  userId: string;
  now: string;
  newId: () => string;
  debtRecords: DebtRecord[];
  categories: FriendSplitCategoryCandidate[];
  account?: FinanceAccount;
  original?: FinanceTransaction;
}

export function planFriendSplit(request: FriendSplitRequest, context: SplitContext) {
  const { txData } = request;
  const { account, original, userId, now, newId } = context;
  if (txData.type !== 'expense') throw new Error('Only expense transactions can be split with friends.');
  if (!Number.isFinite(txData.amount) || txData.amount <= 0) throw new Error('Enter a positive split total.');
  if (original?.splitGroupId) throw new Error('This transaction has already been split.');
  const available = context.debtRecords.filter((d) => d.userId === userId && !d.deletedAt);
  const totalOutflow = roundSplitAmount(txData.amount);
  const rawEntries = request.splits ?? [
    { friendName: request.friendName, friendShareAmount: request.friendShareAmount },
  ];
  const entries = normalizeFriendSplitEntries({
    rawEntries,
    isMulti: Boolean(request.splits),
    totalOutflow,
    debtRecords: available,
    existingDebtId: request.existingDebtId,
  });
  const friendShare = roundSplitAmount(entries.reduce((sum, e) => sum + e.roundedShare, 0));
  const userShare = roundSplitAmount(totalOutflow - friendShare);
  const group = newId();
  const date = txData.date.slice(0, 10);
  const monthKey = date.slice(0, 7);
  const stamp = {
    userId,
    createdAt: now,
    updatedAt: now,
    generationCounter: 1,
    isDirty: true,
    deletedAt: null,
  };
  const billing = account?.type === 'credit_card' ? resolveCardBillingConfig(account) : undefined;
  const statementCycleKey = billing
    ? resolveTransactionCycle(date, billing.billingDay, billing.dueDay, txData.statementCycleKey)
    : txData.statementCycleKey;
  const transactions: FinanceTransaction[] = [];
  const debtWrites = new Map<string, DebtRecord>();
  const debts: DebtRecord[] = [];
  const installments: DebtInstallment[] = [];
  const addLeg = (
    fields: Pick<FinanceTransaction, 'title' | 'amount' | 'categoryId' | 'tags'> & Partial<FinanceTransaction>
  ) => {
    const existing = transactions.length === 0 ? original : undefined;
    const row: FinanceTransaction = {
      merchantName: txData.merchantName,
      rawMerchant: txData.rawMerchant,
      isRecurring: false,
      type: 'expense',
      ...fields,
      ...stamp,
      accountId: txData.accountId,
      date,
      monthKey,
      statementCycleKey,
      id: existing?.id ?? newId(),
      splitGroupId: group,
      createdAt: existing?.createdAt ?? now,
      generationCounter: existing ? (existing.generationCounter ?? 1) + 1 : 1,
    };
    transactions.push(row);
    return row;
  };
  if (userShare > 0 || friendShare === 0) {
    const { skipAutoDietBridge: _skip, ...personal } = txData;
    addLeg({
      ...personal,
      amount: userShare,
      notes: formatUserSplitNotes(txData.notes, entries, userShare),
      tags: [...new Set([...(txData.tags ?? []), 'split', ...entries.map((e) => e.friendLower)])],
    });
  }
  const categoryId = findFriendSplitDebtCategory(context.categories)?.id ?? txData.categoryId;
  for (const entry of entries) {
    const { cleanFriendName, friendLower, bucketType, roundedShare } = entry;
    const matches = available
      .filter(
        (d) =>
          d.status === 'active' &&
          (d.bucketType ?? 'long_term_loan') === bucketType &&
          d.personName.trim().toLowerCase() === friendLower
      )
      .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.id.localeCompare(b.id));
    const explicit = entry.existingDebtId ? available.find((d) => d.id === entry.existingDebtId) : undefined;
    if (entry.existingDebtId && (!explicit || explicit.personName.trim().toLowerCase() !== friendLower)) {
      throw new Error(`Selected debt does not belong to ${cleanFriendName}.`);
    }
    const candidates = explicit ? [explicit] : matches;
    const previousDebt = candidates[0];
    if (roundedShare === 0 && previousDebt) {
      debts.push(previousDebt);
      continue;
    }
    const lent = explicit?.direction === 'lent' ? explicit : matches.find((d) => d.direction === 'lent');
    let amount = roundedShare;
    for (const borrowed of candidates.filter((d) => d.direction === 'borrowed' && d.remainingAmount > 0)) {
      if (amount === 0) break;
      const offset = roundSplitAmount(Math.min(amount, borrowed.remainingAmount));
      const installmentId = newId();
      const note = `Repayment via split: ${txData.title}`;
      const leg = addLeg({
        title: `Debt Installment Paid to ${borrowed.personName}`,
        amount: offset,
        categoryId,
        subcategory: 'Friend Debt Repayment',
        notes: note,
        tags: ['debt-installment', friendLower, 'split'],
        linkedDebtId: borrowed.id,
        linkedDebtInstallmentId: installmentId,
      });
      const remainingAmount = roundSplitAmount(borrowed.remainingAmount - offset);
      const updated: DebtRecord = {
        ...borrowed,
        totalRepaidAmount: roundSplitAmount(borrowed.totalRepaidAmount + offset),
        remainingAmount,
        status: remainingAmount === 0 ? 'settled' : 'active',
        paidInstallments: borrowed.isEmi ? (borrowed.paidInstallments ?? 0) + 1 : borrowed.paidInstallments,
        updatedAt: now,
        generationCounter: (borrowed.generationCounter ?? 1) + 1,
        isDirty: true,
      };
      debtWrites.set(updated.id, updated);
      installments.push({
        ...stamp,
        id: installmentId,
        debtId: borrowed.id,
        amount: offset,
        date,
        monthKey,
        paymentMethod: 'offset_expense',
        transactionId: leg.id,
        note,
        balanceAfterPayment: remainingAmount,
      });
      amount = roundSplitAmount(amount - offset);
      if (amount === 0) debts.push(updated);
    }
    if (roundedShare > 0 && amount === 0) continue;
    if (amount > 0) {
      addLeg({
        title: `${cleanFriendName}'s Share: ${txData.title}`,
        amount,
        categoryId,
        subcategory: 'Friend Split',
        notes: `Friend split portion for ${cleanFriendName} · ${txData.title}`,
        tags: [...new Set([...(txData.tags ?? []), 'split', friendLower, 'friend-share'])],
      });
    }
    const debt: DebtRecord = lent
      ? {
          ...lent,
          principalAmount: roundSplitAmount(lent.principalAmount + amount),
          remainingAmount: roundSplitAmount(lent.remainingAmount + amount),
          status: 'active',
          notes: [lent.notes, `Top-up +${formatINR(amount)}: Split: ${txData.title} (${date})`]
            .filter(Boolean)
            .join(' | '),
          updatedAt: now,
          generationCounter: (lent.generationCounter ?? 1) + 1,
          isDirty: true,
        }
      : {
          ...stamp,
          id: newId(),
          personName: cleanFriendName,
          direction: 'lent',
          title: `Everyday Split: ${txData.title}`,
          principalAmount: amount,
          totalRepaidAmount: 0,
          remainingAmount: amount,
          startDate: date,
          repaymentSchedule: 'flexible',
          status: 'active',
          bucketType,
          color: '#10b981',
          notes: `Created from split expense "${txData.title}" on ${date}`,
        };
    debtWrites.set(debt.id, debt);
    debts.push(debt);
  }
  return {
    transaction: transactions[0],
    debt: debts[0],
    transactions,
    debts,
    installments,
    debtWrites: [...debtWrites.values()],
    splitGroupId: group,
    userShare,
    friendShare,
  };
}

// Recompute the affected card's billed statement while its transactions are still locked.
export function planSplitCardStatement(
  account: FinanceAccount,
  transactions: FinanceTransaction[],
  statements: CreditCardStatement[],
  referenceDate: string,
  now: string
): CreditCardStatement | undefined {
  const { currentBilledStatement: billed } = computeCreditCardSummary({
    account,
    transactions,
    persistedStatements: statements,
    referenceDate,
  });
  if (!billed) return;
  const existing = statements.find((s) => s.id === billed.id);
  if (existing) {
    const { calculatedAmount, totalDue, remainingDue, status, dueDate } = billed;
    return {
      ...existing,
      calculatedAmount,
      totalDue,
      remainingDue,
      status,
      dueDate,
      isDirty: true,
      generationCounter: (existing.generationCounter ?? 1) + 1,
      updatedAt: now,
    };
  }
  const hasPayment = transactions.some(
    (tx) => !tx.deletedAt && (tx.paidStatementId === billed.id || tx.paidStatementId === billed.cycleKey)
  );
  return {
    ...billed,
    userId: account.userId,
    paidAmount: hasPayment ? billed.paidAmount : 0,
    isDirty: true,
    createdAt: now,
    updatedAt: now,
  };
}
