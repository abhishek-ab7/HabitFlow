/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  getLocalIsoDate,
  normalizePaydayOfMonth,
  parsePaydayFromNotes,
  stripPaydayNoteTag,
  upsertPaydayNoteTag,
} from '@habitflow/core';
import type {
  CreditCardStatement,
  FinanceAccount,
  FinanceBudget,
  FinanceCategorizationRule,
  FinanceCategory,
  FinanceNetWorthSnapshot,
  FinanceTransaction,
} from '@habitflow/core';
import { isMissingColumnKnown } from '../column-fallback';

export * from './finance-tracker-mappers';

const orVal = <T>(v: unknown, fb: T): T => (v as T) || fb;
const numOr = (v: unknown, fb = 0): number => Number(v || fb);

function isoTimestamps(r: { created_at?: string; updated_at?: string }) {
  const now = new Date().toISOString();
  return { createdAt: r.created_at || r.updated_at || now, updatedAt: r.updated_at || now, isDirty: false };
}

export function mapCategoryToRemote(cat: FinanceCategory, uid: string): Record<string, unknown> {
  const now = new Date().toISOString();
  return {
    id: cat.id, user_id: uid, name: cat.name, slug: cat.slug, type: cat.type,
    icon: cat.icon, color: cat.color, monthly_budget_limit: numOr(cat.monthlyBudgetLimit),
    rollover_enabled: !!cat.rolloverEnabled, subcategories: orVal(cat.subcategories, []),
    order_index: cat.order ?? 0, is_system: !!cat.isSystem, is_archived: !!cat.archived || !!cat.deletedAt,
    deleted_at: orVal(cat.deletedAt, null), generation_counter: orVal(cat.generationCounter, 1),
    created_at: orVal(cat.createdAt, now), updated_at: orVal(cat.updatedAt, now),
  };
}

export function mapCategoryToLocal(r: any, local: FinanceCategory | undefined): FinanceCategory {
  return {
    id: r.id, userId: r.user_id, name: r.name, slug: r.slug, type: r.type,
    icon: r.icon, color: r.color, monthlyBudgetLimit: numOr(r.monthly_budget_limit),
    rolloverEnabled: r.rollover_enabled ?? local?.rolloverEnabled ?? false,
    subcategories: orVal(r.subcategories, []), order: r.order_index ?? 0,
    isSystem: !!r.is_system, archived: !!r.is_archived,
    deletedAt: r.deleted_at || (r.is_archived ? r.updated_at : null),
    generationCounter: orVal(r.generation_counter, 1), ...isoTimestamps(r),
  };
}

export function mapAccountToRemote(acc: FinanceAccount, uid: string): Record<string, unknown> {
  const now = new Date().toISOString();
  return {
    id: acc.id, user_id: uid, name: acc.name, type: acc.type, balance: numOr(acc.balance),
    credit_limit: acc.creditLimit !== undefined ? Number(acc.creditLimit) : null,
    billing_day: acc.billingDay ?? acc.statementDay ?? null,
    statement_day: acc.statementDay ?? acc.billingDay ?? null,
    due_day: acc.dueDay ?? null, grace_period_days: acc.gracePeriodDays ?? null,
    last_statement_checked_at: acc.lastStatementCheckedAt ?? null,
    include_in_net_worth: acc.includeInNetWorth !== false,
    spendable_balance_confirmed: !!acc.spendableBalanceConfirmed,
    linked_bank_account_id: acc.linkedBankAccountId ?? null,
    currency: orVal(acc.currency, 'INR'), color: orVal(acc.color, '#10b981'),
    icon: orVal(acc.icon, 'Landmark'), is_default: !!acc.isDefault,
    is_archived: !!acc.archived || !!acc.deletedAt, deleted_at: orVal(acc.deletedAt, null),
    generation_counter: orVal(acc.generationCounter, 1),
    created_at: orVal(acc.createdAt, now), updated_at: orVal(acc.updatedAt, now),
  };
}

export function mapAccountToLocal(r: any, local: FinanceAccount | undefined): FinanceAccount {
  const hasLimit = r.credit_limit !== null && r.credit_limit !== undefined;
  return {
    id: r.id, userId: r.user_id, name: r.name, type: r.type, balance: numOr(r.balance),
    currency: orVal(r.currency, 'INR'), color: orVal(r.color, '#10b981'),
    icon: orVal(r.icon, 'Wallet'), isDefault: !!r.is_default, archived: !!r.is_archived,
    deletedAt: orVal(r.deleted_at, null), generationCounter: orVal(r.generation_counter, 1),
    creditLimit: hasLimit ? Number(r.credit_limit) : local?.creditLimit,
    lastStatementCheckedAt: r.last_statement_checked_at ?? local?.lastStatementCheckedAt,
    includeInNetWorth: r.include_in_net_worth ?? local?.includeInNetWorth ?? true,
    spendableBalanceConfirmed: r.spendable_balance_confirmed ?? local?.spendableBalanceConfirmed,
    linkedBankAccountId: r.linked_bank_account_id === null ? undefined : r.linked_bank_account_id ?? local?.linkedBankAccountId,
    billingDay: r.billing_day ?? r.statement_day ?? local?.billingDay,
    statementDay: r.statement_day ?? r.billing_day ?? local?.statementDay,
    dueDay: r.due_day ?? local?.dueDay, gracePeriodDays: r.grace_period_days ?? local?.gracePeriodDays,
    ...isoTimestamps(r),
  };
}

export function mapStatementToRemote(s: CreditCardStatement, uid: string): Record<string, unknown> {
  const now = new Date().toISOString();
  return {
    id: s.id, user_id: uid, account_id: s.accountId, cycle_key: s.cycleKey,
    period_start: s.periodStart, period_end: s.periodEnd, due_date: s.dueDate,
    calculated_amount: numOr(s.calculatedAmount), manual_adjustment: numOr(s.manualAdjustment),
    total_due: numOr(s.totalDue), carried_forward_amount: numOr(s.carriedForwardAmount),
    paid_amount: numOr(s.paidAmount), remaining_due: numOr(s.remainingDue),
    status: orVal(s.status, 'billed'), paid_at: orVal(s.paidAt, null), notes: orVal(s.notes, null),
    generation_counter: orVal(s.generationCounter, 1),
    created_at: orVal(s.createdAt, now), updated_at: orVal(s.updatedAt, now),
    deleted_at: orVal(s.deletedAt, null),
  };
}

export function mapStatementToLocal(r: any): CreditCardStatement {
  return {
    id: r.id, userId: r.user_id, accountId: r.account_id, cycleKey: r.cycle_key,
    periodStart: r.period_start, periodEnd: r.period_end, dueDate: r.due_date,
    calculatedAmount: numOr(r.calculated_amount),
    manualAdjustment: Number(r.manualAdjustment || r.manual_adjustment || 0),
    totalDue: numOr(r.total_due), carriedForwardAmount: numOr(r.carried_forward_amount),
    paidAmount: numOr(r.paid_amount), remainingDue: numOr(r.remaining_due),
    status: r.status as CreditCardStatement['status'], paidAt: orVal(r.paid_at, null),
    notes: orVal(r.notes, undefined), deletedAt: orVal(r.deleted_at, null),
    generationCounter: orVal(r.generation_counter, 1), ...isoTimestamps(r),
  };
}

export function mapBudgetToRemote(budget: FinanceBudget, uid: string): Record<string, unknown> {
  const normalizedPayday = normalizePaydayOfMonth(budget.paydayOfMonth);
  const notes =
    normalizedPayday !== undefined && isMissingColumnKnown('finance_budgets', 'payday_of_month')
      ? upsertPaydayNoteTag(budget.notes, normalizedPayday)
      : stripPaydayNoteTag(budget.notes) || null;
  return {
    id: budget.id, user_id: uid, month_key: budget.monthKey, total_budget: budget.totalBudget,
    expected_income: budget.expectedIncome, planned_sip_amount: numOr(budget.plannedSipAmount),
    payday_confirmed: !!budget.paydayConfirmed,
    payday_of_month: normalizedPayday ?? null, budget_mode: orVal(budget.budgetMode, 'cap'),
    assigned_income: budget.assignedIncome !== undefined ? Number(budget.assignedIncome) : null,
    currency: budget.currency, notes, deleted_at: orVal(budget.deletedAt, null),
    generation_counter: orVal(budget.generationCounter, 1),
    created_at: budget.createdAt, updated_at: budget.updatedAt,
  };
}

export function mapBudgetToLocal(r: any, local: FinanceBudget | undefined): FinanceBudget {
  const hasAssigned = r.assigned_income !== null && r.assigned_income !== undefined;
  return {
    id: r.id, userId: r.user_id, monthKey: r.month_key,
    paydayConfirmed: r.payday_confirmed ?? local?.paydayConfirmed,
    paydayOfMonth:
      normalizePaydayOfMonth(r.payday_of_month) ?? parsePaydayFromNotes(r.notes) ?? local?.paydayOfMonth,
    budgetMode: r.budget_mode === 'zero_based' ? 'zero_based' : local?.budgetMode || 'cap',
    currency: orVal(r.currency, 'INR'), notes: stripPaydayNoteTag(r.notes),
    deletedAt: orVal(r.deleted_at, null), generationCounter: orVal(r.generation_counter, 1),
    totalBudget: numOr(r.total_budget), expectedIncome: numOr(r.expected_income),
    plannedSipAmount: r.planned_sip_amount ? Number(r.planned_sip_amount) : local?.plannedSipAmount ?? 0,
    assignedIncome: hasAssigned ? Number(r.assigned_income) : local?.assignedIncome,
    ...isoTimestamps(r),
  };
}

export function mapTransactionToRemote(tx: FinanceTransaction, uid: string): Record<string, unknown> {
  const localToday = getLocalIsoDate();
  const safeMonthKey = tx.monthKey || (tx.date ? tx.date.slice(0, 7) : localToday.slice(0, 7));
  const now = new Date().toISOString();
  return {
    id: tx.id, user_id: uid, title: orVal(tx.title, 'Untitled Transaction'),
    merchant_name: orVal(tx.merchantName, null), raw_merchant: orVal(tx.rawMerchant, null),
    amount: numOr(tx.amount), type: orVal(tx.type, 'expense'), category_id: tx.categoryId,
    subcategory: orVal(tx.subcategory, null), account_id: tx.accountId,
    to_account_id: orVal(tx.toAccountId, null), date: orVal(tx.date, localToday),
    month_key: safeMonthKey, notes: orVal(tx.notes, null), tags: Array.isArray(tx.tags) ? tx.tags : [],
    is_recurring: !!tx.isRecurring, recurrence_rule: orVal(tx.recurrenceRule, null),
    needs_review: !!tx.needsReview, split_group_id: orVal(tx.splitGroupId, null),
    linked_commitment_id: orVal(tx.linkedCommitmentId, null),
    commitment_contribution_type: tx.linkedCommitmentId
      ? orVal(tx.commitmentContributionType, 'offset_expense')
      : null,
    linked_debt_id: orVal(tx.linkedDebtId, null),
    linked_debt_installment_id: orVal(tx.linkedDebtInstallmentId, null),
    linked_emi_id: orVal(tx.linkedEmiId, null), linked_sip_id: orVal(tx.linkedSipId, null),
    linked_goal_id: orVal(tx.linkedGoalId, null),
    statement_cycle_key: tx.statementCycleKey ?? null, paid_statement_id: tx.paidStatementId ?? null,
    is_credit_card_payment: !!tx.isCreditCardPayment, dedup_key: tx.dedupKey ?? null,
    deleted_at: orVal(tx.deletedAt, null),
    generation_counter: orVal(tx.generationCounter, 1),
    created_at: orVal(tx.createdAt, now), updated_at: orVal(tx.updatedAt, now),
  };
}

export function mapTransactionToLocal(r: any, local: FinanceTransaction | undefined): FinanceTransaction {
  return {
    id: r.id, userId: r.user_id, title: r.title,
    merchantName: r.merchant_name ?? local?.merchantName,
    rawMerchant: r.raw_merchant ?? local?.rawMerchant,
    amount: numOr(r.amount), type: orVal(r.type, 'expense') as FinanceTransaction['type'],
    categoryId: r.category_id, subcategory: orVal(r.subcategory, undefined),
    accountId: r.account_id, toAccountId: orVal(r.to_account_id, undefined),
    date: r.date, monthKey: r.month_key || (r.date ? r.date.slice(0, 7) : ''),
    notes: orVal(r.notes, undefined), tags: Array.isArray(r.tags) ? r.tags : [],
    isRecurring: !!r.is_recurring, recurrenceRule: orVal(r.recurrence_rule, undefined),
    needsReview: r.needs_review ?? local?.needsReview ?? false,
    splitGroupId: r.split_group_id ?? local?.splitGroupId ?? null,
    linkedCommitmentId: orVal(r.linked_commitment_id, null),
    commitmentContributionType: orVal(r.commitment_contribution_type, null),
    linkedDebtId: orVal(r.linked_debt_id, null),
    linkedDebtInstallmentId: orVal(r.linked_debt_installment_id, null),
    linkedEmiId: orVal(r.linked_emi_id, null),
    linkedSipId: r.linked_sip_id ?? local?.linkedSipId ?? null,
    linkedGoalId: r.linked_goal_id ?? local?.linkedGoalId ?? null,
    statementCycleKey: r.statement_cycle_key ?? local?.statementCycleKey ?? null,
    paidStatementId: r.paid_statement_id ?? local?.paidStatementId ?? null,
    isCreditCardPayment: r.is_credit_card_payment ?? local?.isCreditCardPayment ?? false,
    dedupKey: r.dedup_key ?? local?.dedupKey ?? null,
    deletedAt: orVal(r.deleted_at, null), generationCounter: orVal(r.generation_counter, 1),
    ...isoTimestamps(r),
  };
}

export function mapRuleToRemote(rule: FinanceCategorizationRule, uid: string): Record<string, unknown> {
  return {
    id: rule.id, user_id: uid, match_pattern: rule.matchPattern,
    clean_merchant_name: rule.cleanMerchantName, category_id: rule.categoryId,
    subcategory: orVal(rule.subcategory, null), account_id: orVal(rule.accountId, null),
    default_tags: orVal(rule.defaultTags, []),
    auto_approve: !!rule.autoApprove,
    max_auto_amount: rule.maxAutoAmount !== undefined ? Number(rule.maxAutoAmount) : null,
    trusted_merchant: !!rule.trustedMerchant,
    approved_at: rule.approvedAt ?? null,
    is_active: rule.isActive && !rule.deletedAt, deleted_at: orVal(rule.deletedAt, null),
    generation_counter: orVal(rule.generationCounter, 1),
    created_at: rule.createdAt, updated_at: rule.updatedAt,
  };
}

export function mapRuleToLocal(r: any): FinanceCategorizationRule {
  return {
    id: r.id, userId: r.user_id, matchPattern: r.match_pattern,
    cleanMerchantName: r.clean_merchant_name, categoryId: r.category_id,
    subcategory: orVal(r.subcategory, undefined), accountId: orVal(r.account_id, undefined),
    defaultTags: orVal(r.default_tags, []),
    autoApprove: !!r.auto_approve,
    maxAutoAmount: r.max_auto_amount !== null && r.max_auto_amount !== undefined ? Number(r.max_auto_amount) : undefined,
    trustedMerchant: !!r.trusted_merchant,
    approvedAt: r.approved_at ?? null,
    isActive: !!r.is_active, deletedAt: orVal(r.deleted_at, null),
    generationCounter: orVal(r.generation_counter, 1), ...isoTimestamps(r),
  };
}

const SNAPSHOT_PAIRS = [
  ['liquidAssets', 'liquid_assets'], ['investmentAssets', 'investment_assets'],
  ['friendReceivables', 'friend_receivables'], ['totalAssets', 'total_assets'],
  ['creditCardLiabilities', 'credit_card_liabilities'], ['emiRemainingPrincipal', 'emi_remaining_principal'],
  ['friendPayables', 'friend_payables'], ['totalLiabilities', 'total_liabilities'],
  ['netWorth', 'net_worth'],
] as const;

function mapSnapshotAmounts(src: Record<string, any>, dir: 'toRemote' | 'toLocal'): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [lk, rk] of SNAPSHOT_PAIRS) {
    out[dir === 'toRemote' ? rk : lk] = numOr(src[dir === 'toRemote' ? lk : rk]);
  }
  return out;
}

export function mapNetWorthSnapshotToRemote(snap: FinanceNetWorthSnapshot, uid: string): Record<string, unknown> {
  return {
    id: snap.id, user_id: uid, month_key: snap.monthKey, snapshot_date: snap.snapshotDate,
    deleted_at: orVal(snap.deletedAt, null), generation_counter: orVal(snap.generationCounter, 1),
    created_at: snap.createdAt, updated_at: snap.updatedAt, ...mapSnapshotAmounts(snap, 'toRemote'),
  };
}

export function mapNetWorthSnapshotToLocal(r: any): FinanceNetWorthSnapshot {
  return {
    id: r.id, userId: r.user_id, monthKey: r.month_key, snapshotDate: r.snapshot_date,
    deletedAt: orVal(r.deleted_at, null), generationCounter: orVal(r.generation_counter, 1),
    ...mapSnapshotAmounts(r, 'toLocal'), ...isoTimestamps(r),
  } as FinanceNetWorthSnapshot;
}
