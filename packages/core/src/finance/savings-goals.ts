import { getIstIsoDate } from '../date';
import type {
  FinanceAccount,
  FinanceSipPlan,
  FinanceTransaction,
  Goal,
} from '../types';
import { daysBetween, normalizeIsoDate, roundCurrency } from './credit-card-cycles';

export interface SavingsGoalProgressInput {
  accounts: FinanceAccount[];
  sipPlans: FinanceSipPlan[];
  transactions: FinanceTransaction[];
  todayIso?: string;
}

export interface SavingsGoalDepositEntry {
  transaction: FinanceTransaction;
  direction: 'deposit' | 'withdrawal';
  signedAmount: number;
  countsInNetContributions: boolean;
}

export interface SavingsGoalProgress {
  goalId: string;
  targetAmount: number;
  startingAmount: number;
  linkedAccountsTotal: number;
  linkedSipsTotal: number;
  netDepositContributions: number;
  currentAmount: number;
  remainingAmount: number;
  progressPct: number;
  daysRemaining: number;
  isOverdue: boolean;
  requiredMonthlyPace: number;
  isOnTrack: boolean;
  isCompleted: boolean;
  deposits: SavingsGoalDepositEntry[];
}

export function computeSavingsGoalProgress(
  goal: Goal,
  input: SavingsGoalProgressInput
): SavingsGoalProgress {
  const todayIso = normalizeIsoDate(input.todayIso || getIstIsoDate()) || getIstIsoDate();
  const startingAmount = roundCurrency(Math.max(0, Number(goal.financialLink?.startingAmount ?? 0) || 0));
  const targetAmount = roundCurrency(Math.max(0, Number(goal.financialLink?.targetAmount ?? 0) || 0));

  const linkedAccountIds = new Set(
    (goal.financialLink?.linkedAccountIds ?? []).filter((id) => typeof id === 'string' && id.trim())
  );
  const linkedSipIds = new Set(
    (goal.financialLink?.linkedSipIds ?? []).filter((id) => typeof id === 'string' && id.trim())
  );

  const activeAccounts = (input.accounts ?? []).filter((a) => !a.deletedAt && !a.archived);
  const linkedAccountsTotal =
    linkedAccountIds.size > 0
      ? roundCurrency(
          activeAccounts
            .filter((acc) => linkedAccountIds.has(acc.id))
            .reduce((sum, acc) => sum + Math.max(0, Number(acc.balance) || 0), 0)
        )
      : 0;

  const activeSips = (input.sipPlans ?? []).filter((s) => !s.deletedAt);
  const linkedSipsTotal =
    linkedSipIds.size > 0
      ? roundCurrency(
          activeSips
            .filter((sip) => linkedSipIds.has(sip.id))
            .reduce((sum, sip) => sum + Math.max(0, Number(sip.currentValue || sip.totalInvested || 0)), 0)
        )
      : 0;

  const linkedTxs = (input.transactions ?? [])
    .filter((tx) => !tx.deletedAt && tx.linkedGoalId === goal.id)
    .sort((a, b) => {
      const dateCmp = normalizeIsoDate(b.date).localeCompare(normalizeIsoDate(a.date));
      if (dateCmp !== 0) return dateCmp;
      return (b.createdAt ?? b.id).localeCompare(a.createdAt ?? a.id);
    });

  let netDepositContributions = 0;
  const deposits: SavingsGoalDepositEntry[] = linkedTxs.map((tx) => {
    const absAmount = roundCurrency(Math.max(0, Number(tx.amount) || 0));
    const tags = Array.isArray(tx.tags) ? tx.tags : [];
    const isWithdrawal = tx.type === 'income' || tags.includes('savings-withdrawal');
    const direction: 'deposit' | 'withdrawal' = isWithdrawal ? 'withdrawal' : 'deposit';
    const signedAmount = isWithdrawal ? -absAmount : absAmount;

    const isLinkedAccountTransfer =
      tx.type === 'transfer' &&
      ((Boolean(tx.toAccountId) && linkedAccountIds.has(tx.toAccountId!)) ||
        linkedAccountIds.has(tx.accountId));
    const countsInNetContributions = !isLinkedAccountTransfer;

    if (countsInNetContributions) {
      netDepositContributions = roundCurrency(netDepositContributions + signedAmount);
    }

    return {
      transaction: tx,
      direction,
      signedAmount,
      countsInNetContributions,
    };
  });

  const currentAmount = roundCurrency(
    Math.max(0, startingAmount + linkedAccountsTotal + linkedSipsTotal + netDepositContributions)
  );
  const remainingAmount = roundCurrency(Math.max(0, targetAmount - currentAmount));
  const progressPct =
    targetAmount > 0 ? Math.min(100, Math.round((currentAmount / targetAmount) * 100)) : 0;

  const isCompleted =
    goal.status === 'completed' || (targetAmount > 0 && currentAmount >= targetAmount);

  const deadlineIso = normalizeIsoDate(goal.deadline || todayIso) || todayIso;
  const startIso = normalizeIsoDate(goal.startDate || goal.createdAt || todayIso) || todayIso;
  const rawDiff = daysBetween(todayIso, deadlineIso);
  const daysRemaining = Math.max(0, rawDiff);
  const isOverdue = !isCompleted && rawDiff < 0;

  let requiredMonthlyPace = 0;
  if (!isCompleted && remainingAmount > 0) {
    if (daysRemaining <= 0) {
      requiredMonthlyPace = remainingAmount;
    } else {
      requiredMonthlyPace = Math.ceil(remainingAmount / Math.max(1 / 30, daysRemaining / 30.4375));
    }
  }

  const totalDays = Math.max(0, daysBetween(startIso, deadlineIso));
  const daysElapsed = Math.max(0, daysBetween(startIso, todayIso));
  const expectedPct = totalDays > 0 ? Math.min(100, (daysElapsed / totalDays) * 100) : 0;
  const isOnTrack = isCompleted ? true : progressPct >= expectedPct - 10;

  return {
    goalId: goal.id,
    targetAmount,
    startingAmount,
    linkedAccountsTotal,
    linkedSipsTotal,
    netDepositContributions,
    currentAmount,
    remainingAmount,
    progressPct,
    daysRemaining,
    isOverdue,
    requiredMonthlyPace,
    isOnTrack,
    isCompleted,
    deposits,
  };
}
