import type { FinanceRecurringBill, FinanceTransaction } from '../types';

export function dateInFinanceMonth(monthKey: string, day: number): string {
  const [year, month] = monthKey.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return monthKey + '-' + String(Math.min(lastDay, Math.max(1, day))).padStart(2, '0');
}

export function getRecurringBillIntervalMonths(
  bill: Pick<FinanceRecurringBill, 'cadence' | 'intervalMonths'>
): number {
  switch (bill.cadence) {
    case 'yearly':
      return 12;
    case 'half_yearly':
      return 6;
    case 'quarterly':
      return 3;
    case 'custom':
      return Math.max(1, Math.round(bill.intervalMonths ?? 1));
    default:
      return 1;
  }
}

export function isRecurringBillScheduleUnconfirmed(
  bill: Pick<FinanceRecurringBill, 'isActive' | 'deletedAt' | 'cadence' | 'nextDueDate'>
): boolean {
  return Boolean(bill.isActive && !bill.deletedAt && bill.cadence !== 'monthly' && !bill.nextDueDate);
}

export function addMonthsToMonthKey(monthKey: string, deltaMonths: number): string {
  const [year, month] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1 + deltaMonths, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function recurringBillDueDate(
  bill: FinanceRecurringBill,
  monthKey: string
): string | undefined {
  if (!bill.isActive || bill.deletedAt || bill.lastPaidMonthKey === monthKey) return;
  const interval = getRecurringBillIntervalMonths(bill);

  // If paid recently within the current cadence cycle, it is not due again yet
  if (bill.lastPaidMonthKey) {
    const [lastYear, lastMonth] = bill.lastPaidMonthKey.split('-').map(Number);
    const [targetYear, targetMonth] = monthKey.split('-').map(Number);
    const elapsed = (targetYear - lastYear) * 12 + (targetMonth - lastMonth);
    if (elapsed >= 0 && elapsed < interval) return;
  }

  const [year, month] = monthKey.split('-').map(Number);
  const anchor = bill.nextDueDate?.slice(0, 7);
  if (anchor) {
    const [startYear, startMonth] = anchor.split('-').map(Number);
    const distance = (year - startYear) * 12 + month - startMonth;
    if (distance < 0 || distance % interval !== 0) return;
    if (distance === 0) return bill.nextDueDate;
  } else if (bill.cadence !== 'monthly') {
    // Non-monthly bills with unconfirmed schedules must never be guessed silently
    return;
  }
  return dateInFinanceMonth(monthKey, bill.dueDayOfMonth);
}

/**
 * Computes the next confirmed due date after a recurring bill is paid,
 * advancing by its cadence interval with end-of-month clamping.
 */
export function advanceRecurringBillDueDate(
  bill: Pick<FinanceRecurringBill, 'cadence' | 'intervalMonths' | 'nextDueDate' | 'dueDayOfMonth'>,
  paidDateIso: string
): string {
  const interval = getRecurringBillIntervalMonths(bill);
  const anchorMonth = bill.nextDueDate?.slice(0, 7) || paidDateIso.slice(0, 7);
  const nextMonthKey = addMonthsToMonthKey(anchorMonth, interval);
  return dateInFinanceMonth(nextMonthKey, bill.dueDayOfMonth);
}

/**
 * Suggests a next due date for a recurring bill whose schedule is unconfirmed,
 * derived from `lastPaidMonthKey` or prior matching payment transactions.
 * Always requires explicit user confirmation before being saved as `nextDueDate`.
 */
export function suggestNextRecurringBillDueDate(
  bill: FinanceRecurringBill,
  transactions: FinanceTransaction[],
  todayIso: string
): string | null {
  if (bill.nextDueDate) return bill.nextDueDate;
  const interval = getRecurringBillIntervalMonths(bill);

  let anchorMonth: string | null = bill.lastPaidMonthKey ?? null;
  if (!anchorMonth) {
    const normalizedName = bill.name.trim().toLowerCase();
    const matching = transactions
      .filter(
        (t) =>
          !t.deletedAt &&
          t.type === 'expense' &&
          normalizedName.length >= 3 &&
          (t.title.toLowerCase().includes(normalizedName) ||
            (t.merchantName ?? '').toLowerCase().includes(normalizedName))
      )
      .sort((a, b) => b.date.localeCompare(a.date));
    if (matching[0]) {
      anchorMonth = matching[0].monthKey || matching[0].date.slice(0, 7);
    }
  }
  if (!anchorMonth) return null;

  let candidateMonth = addMonthsToMonthKey(anchorMonth, interval);
  let candidateDate = dateInFinanceMonth(candidateMonth, bill.dueDayOfMonth);
  let guard = 0;
  while (candidateDate < todayIso && guard < 24) {
    candidateMonth = addMonthsToMonthKey(candidateMonth, interval);
    candidateDate = dateInFinanceMonth(candidateMonth, bill.dueDayOfMonth);
    guard += 1;
  }
  return candidateDate;
}
