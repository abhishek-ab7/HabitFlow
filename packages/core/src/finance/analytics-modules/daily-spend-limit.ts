import { computeCreditCardSummary } from '../credit-card-cycles';
import { dateInFinanceMonth, recurringBillDueDate } from '../recurring-dates';
import type { MonthlySummaryInput } from './monthly-summary';

const liquidTypes = new Set(['bank', 'upi', 'cash', 'wallet']);
const daysBetween = (from: string, until: string) =>
  Math.round((Date.parse(until) - Date.parse(from)) / 86_400_000);

export function calculateCashLimit(
  input: MonthlySummaryInput,
  today: string,
  commitmentRemaining: (id: string, month: string) => number,
) {
  const { accounts = [], budgets, transactions, creditCardStatements, recurringBills,
    emiTrackers, sipPlans, commitments, debtRecords, debtInstallments } = input;
  const confirmed = accounts.filter((account) =>
    !account.archived && !account.deletedAt && account.spendableBalanceConfirmed && liquidTypes.has(account.type),
  ).filter((account) => !(account.type === 'upi' && account.linkedBankAccountId));
  const currentMonth = today.slice(0, 7);
  const payday = budgets.filter((budget) =>
    !budget.deletedAt && budget.monthKey <= currentMonth && budget.paydayConfirmed,
  ).sort((a, b) => b.monthKey.localeCompare(a.monthKey))[0]?.paydayOfMonth;
  if (!confirmed.length || !payday || currentMonth !== input.monthKey) return null;

  const nextMonth = new Date(today + 'T00:00:00Z');
  nextMonth.setUTCDate(1);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const followingMonth = nextMonth.toISOString().slice(0, 7);
  const paydayThisMonth = dateInFinanceMonth(currentMonth, payday);
  const cutoff = paydayThisMonth > today ? paydayThisMonth : dateInFinanceMonth(followingMonth, payday);
  const months = cutoff.startsWith(currentMonth) ? [currentMonth] : [currentMonth, followingMonth];
  const cardIds = new Set(accounts.filter((a) => a.type === 'credit_card' && !a.archived && !a.deletedAt).map((a) => a.id));
  const cardDues = accounts.filter((account) => cardIds.has(account.id)).flatMap((account) =>
    (computeCreditCardSummary({ account, transactions, persistedStatements: creditCardStatements ?? [], referenceDate: today })
      .unpaidStatements ?? []).filter((statement) => statement.dueDate <= cutoff && statement.remainingDue > 0),
  );
  let reserved = cardDues.reduce((total, statement) => total + statement.remainingDue, 0);

  for (const month of months) {
    const inWindow = (day: number) => dateInFinanceMonth(month, day) <= cutoff;
    reserved += recurringBills.reduce((sum, bill) => {
      const due = recurringBillDueDate(bill, month);
      return sum + (due && due <= cutoff ? bill.amount : 0);
    }, 0);
    reserved += emiTrackers.filter((emi) => !emi.deletedAt && emi.status === 'active' &&
      !cardIds.has(emi.accountId ?? '') && emi.startDate.slice(0, 7) <= month &&
      emi.tenureMonths - emi.paidMonths > months.indexOf(month) &&
      emi.lastPaidMonthKey !== month && inWindow(emi.billingDayOfMonth))
      .reduce((sum, emi) => sum + Math.max(0, emi.emiAmount - transactions
        .filter((t) => !t.deletedAt && t.linkedEmiId === emi.id && t.monthKey === month && t.type === 'expense')
        .reduce((paid, t) => paid + t.amount, 0)), 0);
    const scheduledInvestments = sipPlans.filter((plan) => plan.isActive && !plan.deletedAt &&
      plan.startDate.slice(0, 7) <= month && plan.lastInvestedMonthKey !== month && inWindow(plan.sipDayOfMonth))
      .reduce((sum, plan) => sum + plan.monthlyAmount, 0);
    const plannedInvestment = month === currentMonth ? budgets.find((b) =>
      !b.deletedAt && b.monthKey === month)?.plannedSipAmount ?? 0 : 0;
    const invested = transactions.filter((t) => !t.deletedAt && t.type === 'investment' && t.monthKey === month)
      .reduce((sum, t) => sum + t.amount, 0);
    reserved += Math.max(scheduledInvestments, plannedInvestment - invested);
    reserved += commitments.filter((item) => item.isActive && !item.deletedAt && inWindow(item.dueDayOfMonth))
      .reduce((sum, item) => sum + commitmentRemaining(item.id, month), 0);
    reserved += debtRecords.filter((debt) => debt.direction === 'borrowed' && debt.status === 'active' &&
      !debt.deletedAt && debt.dueDayOfMonth && inWindow(debt.dueDayOfMonth))
      .reduce((sum, debt) => {
        const paid = debtInstallments.filter((i) => !i.deletedAt && i.debtId === debt.id && i.monthKey === month)
          .reduce((total, i) => total + i.amount, 0);
        const installment = debt.plannedMonthlyInstallment ?? debt.remainingAmount;
        return sum + Math.min(debt.remainingAmount, Math.max(0, installment - paid));
      }, 0);
  }
  const remaining = confirmed.reduce((total, account) => total + account.balance, 0) - reserved;
  return { remaining, daily: Math.max(0, Math.floor(remaining / Math.max(1, daysBetween(today, cutoff)))), cutoff };
}
