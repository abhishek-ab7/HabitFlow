import type { FinanceTransaction } from '../types';

const FRIEND_PASS_THROUGH_TAGS = new Set([
  'friend-share',
  'friend-lending',
  'debt-installment',
  'tab-settlement',
]);

const FRIEND_PASS_THROUGH_SUBCATEGORIES = new Set([
  'friend split',
  'friend debt repayment',
  'everyday split settlement',
]);

const RECONCILIATION_ADJUSTMENT_TAGS = new Set([
  'balance-adjustment',
  'reconciliation-adjustment',
  'unbilled-adjustment',
]);

function hasMatchingTag(tx: Pick<FinanceTransaction, 'tags'>, targetSet: ReadonlySet<string>): boolean {
  if (!Array.isArray(tx.tags) || tx.tags.length === 0) return false;
  return tx.tags.some((tag) => targetSet.has(tag.trim().toLowerCase()));
}

/**
 * Identifies pass-through friend money (split shares fronted for friends,
 * money lent out, or repayments/settlements received back) that affects
 * account balances and the Friends Ledger, but is not personal consumption
 * or earned income.
 */
export function isFriendPassThroughTransaction(
  tx: Pick<
    FinanceTransaction,
    'type' | 'tags' | 'subcategory' | 'linkedDebtId' | 'linkedDebtInstallmentId'
  >
): boolean {
  if (hasMatchingTag(tx, FRIEND_PASS_THROUGH_TAGS)) {
    return true;
  }
  const sub = tx.subcategory?.trim().toLowerCase();
  if (sub && FRIEND_PASS_THROUGH_SUBCATEGORIES.has(sub)) {
    return true;
  }
  if (tx.type === 'income' && Boolean(tx.linkedDebtId || tx.linkedDebtInstallmentId)) {
    return true;
  }
  return false;
}

/**
 * Identifies credit-card unbilled or account balance reconciliation adjustments
 * that keep account/card totals accurate without distorting spending pace.
 */
export function isReconciliationAdjustmentTransaction(
  tx: Pick<FinanceTransaction, 'title' | 'tags'>
): boolean {
  if (hasMatchingTag(tx, RECONCILIATION_ADJUSTMENT_TAGS)) {
    return true;
  }
  const normalizedTitle = tx.title.trim().toLowerCase();
  return (
    normalizedTitle.startsWith('unbilled spend adjustment') ||
    normalizedTitle.startsWith('balance adjustment')
  );
}

/**
 * True when a transaction represents actual personal spending that should
 * count toward Safe-to-Spend, monthly spend totals, category budgets, and
 * daily spending pace charts.
 */
export function isCountedInPersonalSpend(tx: FinanceTransaction): boolean {
  if (tx.deletedAt || tx.type !== 'expense') return false;
  if (isFriendPassThroughTransaction(tx)) return false;
  if (isReconciliationAdjustmentTransaction(tx)) return false;
  return true;
}

/**
 * True when a transaction represents actual earned/realized income (excluding
 * friend debt repayments and split settlements).
 */
export function isCountedInPersonalIncome(tx: FinanceTransaction): boolean {
  if (tx.deletedAt || tx.type !== 'income') return false;
  if (isFriendPassThroughTransaction(tx)) return false;
  if (isReconciliationAdjustmentTransaction(tx)) return false;
  return true;
}
