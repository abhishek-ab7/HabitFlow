import {
  computeCreditCardSummary,
  getIstIsoDate,
  type CreditCardStatement,
  type DebtRecord,
  type EmiTracker,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceRecurringBill,
  type FinanceSipPlan,
  type FinanceTransaction,
  type FriendLedgerGroup,
  type MonthlyCommitment,
  type MonthlyFinanceSummary,
  type NetWorthSummaryResult,
} from '@habitflow/core';

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function formatInr(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const isNeg = safe < 0;
  const abs = Math.abs(safe);
  const formatted = showDecimals
    ? abs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : Math.round(abs).toLocaleString('en-IN');
  return isNeg ? `-₹${formatted}` : `₹${formatted}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const m = Number.parseInt(mStr, 10);
  if (!Number.isFinite(m) || m < 1 || m > 12) return monthKey;
  return `${MONTH_NAMES[m - 1]} ${yStr}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number.parseInt(yStr, 10);
  const month = Number.parseInt(mStr, 10);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return monthKey;
  const d = new Date(year, month - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function buildFriendSettlementText(group: FriendLedgerGroup): string {
  const net = group.everydayNet + group.longTermNetPosition;
  if (net > 0) {
    return `Hi ${group.friendName}, quick HabitFlow reminder — net balance to settle is ${formatInr(net)} (owed to me). You can pay via UPI whenever convenient. Thanks!`;
  }
  if (net < 0) {
    return `Hi ${group.friendName}, checking in from HabitFlow — I owe you ${formatInr(Math.abs(net))}. Please share your UPI ID so I can settle it!`;
  }
  return `Hi ${group.friendName}, our HabitFlow ledger is completely settled (₹0 balance)!`;
}

export function buildFinanceQaContext(params: {
  selectedMonthKey: string;
  monthlySummary: MonthlyFinanceSummary;
  netWorth: NetWorthSummaryResult;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  transactions: FinanceTransaction[];
  creditCardStatements?: CreditCardStatement[];
  commitments?: MonthlyCommitment[];
  recurringBills: FinanceRecurringBill[];
  emiTrackers: EmiTracker[];
  sipPlans: FinanceSipPlan[];
  debtRecords: DebtRecord[];
}): Record<string, unknown> {
  const {
    selectedMonthKey,
    monthlySummary,
    netWorth,
    accounts,
    categories,
    transactions,
    creditCardStatements = [],
    commitments = [],
    recurringBills,
    emiTrackers,
    sipPlans,
    debtRecords,
  } = params;

  const todayIso = getIstIsoDate();
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  const creditCards = accounts
    .filter((a) => a.type === 'credit_card' && !a.archived && !a.deletedAt)
    .map((card) => {
      const summary = computeCreditCardSummary({
        account: card,
        transactions,
        persistedStatements: creditCardStatements,
        referenceDate: todayIso,
      });
      return {
        name: card.name,
        billedDueAmount: Math.round(summary.billedDueTotal),
        currentStatementDue: Math.round(summary.currentBilledStatement?.remainingDue ?? 0),
        unbilledSpend: Math.round(summary.unbilledCycle.amount),
        totalOutstanding: Math.round(summary.totalOutstanding),
        creditLimit: Math.round(summary.creditLimit),
        availableCredit: Math.round(summary.availableCredit),
        nextDueDate: summary.nextDueDate,
        daysUntilDue: summary.daysUntilDue,
      };
    });

  return {
    selectedMonth: selectedMonthKey,
    monthlySummary: {
      totalIncome: monthlySummary.totalIncome,
      totalSpent: monthlySummary.totalSpent,
      totalInvested: monthlySummary.totalInvested,
      monthlyBudget: monthlySummary.monthlyBudget,
      safeToSpendDaily: monthlySummary.safeToSpendDaily,
      safeToSpendMonthly: monthlySummary.safeToSpendMonthly,
      remainingDaysInMonth: monthlySummary.remainingDaysInMonth,
      netSavings: monthlySummary.netSavings,
      savingsRate: monthlySummary.savingsRate,
    },
    netWorth,
    creditCards,
    accounts: accounts
      .filter((a) => !a.archived && !a.deletedAt)
      .map((a) => ({ name: a.name, type: a.type, balance: a.balance, creditLimit: a.creditLimit })),
    categories: monthlySummary.categoryBreakdown.map((item) => ({
      name: item.category.name,
      spent: item.spent,
      budgetLimit: item.budgetLimit,
      percentageOfBudget: item.percentageOfBudget,
    })),
    recurringBills: recurringBills
      .filter((b) => b.isActive && !b.deletedAt)
      .map((b) => ({ name: b.name, amount: b.amount, dueDay: b.dueDayOfMonth, cadence: b.cadence })),
    monthlyCommitments: commitments
      .filter((c) => c.isActive && !c.deletedAt)
      .map((c) => ({
        title: c.title,
        recipientName: c.recipientName,
        monthlyTargetAmount: c.monthlyTargetAmount,
        dueDay: c.dueDayOfMonth,
      })),
    activeEmis: emiTrackers
      .filter((e) => e.status === 'active' && !e.deletedAt)
      .map((e) => ({
        loanName: e.loanName,
        emiAmount: e.emiAmount,
        remainingMonths: Math.max(0, e.tenureMonths - e.paidMonths),
      })),
    activeSips: sipPlans
      .filter((s) => s.isActive && !s.deletedAt)
      .map((s) => ({ name: s.name, monthlyAmount: s.monthlyAmount, currentValue: s.currentValue })),
    openFriendDebts: debtRecords
      .filter((d) => d.status === 'active' && !d.deletedAt)
      .map((d) => ({
        personName: d.personName,
        direction: d.direction,
        remainingAmount: d.remainingAmount,
        title: d.title,
      })),
    recentTransactions: transactions.slice(0, 25).map((t) => ({
      title: t.title,
      merchantName: t.merchantName,
      amount: t.amount,
      type: t.type,
      date: t.date,
      category: catMap.get(t.categoryId) ?? 'Other',
    })),
  };
}
