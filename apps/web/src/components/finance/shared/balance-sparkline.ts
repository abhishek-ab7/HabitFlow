import { getLocalIsoDate } from '@/lib/finance/credit-card-cycles';
import type { FinanceAccount, FinanceTransaction } from '@/lib/types';

export interface DailyBalancePoint {
  date: string;
  label: string;
  balance: number;
}

const LIQUID_ACCOUNT_TYPES = new Set<FinanceAccount['type']>(['bank', 'upi', 'cash', 'wallet']);

function parseIsoParts(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map((n) => parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDaysIso(baseIso: string, deltaDays: number): string {
  const dt = parseIsoParts(baseIso);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalIsoDate(dt);
}

function formatShortDateLabel(isoDate: string): string {
  return parseIsoParts(isoDate).toLocaleDateString('en-IN', {
    month: 'short',
    day: 'numeric',
  });
}

function computeTxLiquidDelta(tx: FinanceTransaction, liquidIds: Set<string>): number {
  if (tx.deletedAt) return 0;
  const fromLiquid = liquidIds.has(tx.accountId);
  const toLiquid = Boolean(tx.toAccountId && liquidIds.has(tx.toAccountId));

  if (tx.type === 'income') {
    return fromLiquid ? tx.amount : 0;
  }
  if (tx.type === 'expense' || tx.type === 'investment') {
    return fromLiquid ? -tx.amount : 0;
  }
  if (tx.type === 'transfer') {
    if (fromLiquid && toLiquid) return 0;
    if (fromLiquid && !toLiquid) return -tx.amount;
    if (!fromLiquid && toLiquid) return tx.amount;
  }
  return 0;
}

export function buildDailyLiquidBalanceSeries(
  currentLiquidBalance: number,
  transactions: FinanceTransaction[],
  accounts: FinanceAccount[],
  days = 30,
  todayIso?: string
): DailyBalancePoint[] {
  const safeDays = Math.max(2, days);
  const endDate = todayIso || getLocalIsoDate();
  const liquidIds = new Set(
    accounts
      .filter((a) => !a.deletedAt && !a.archived && a.includeInNetWorth !== false && LIQUID_ACCOUNT_TYPES.has(a.type))
      .map((a) => a.id)
  );

  const dateWindow: string[] = [];
  for (let i = safeDays - 1; i >= 0; i--) {
    dateWindow.push(addDaysIso(endDate, -i));
  }
  const startDate = dateWindow[0];

  const deltaByDate = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.deletedAt || tx.date < startDate || tx.date > endDate) continue;
    const delta = computeTxLiquidDelta(tx, liquidIds);
    if (delta !== 0) {
      deltaByDate.set(tx.date, (deltaByDate.get(tx.date) || 0) + delta);
    }
  }

  const points: DailyBalancePoint[] = new Array(safeDays);
  let running = Math.round(currentLiquidBalance);

  for (let i = safeDays - 1; i >= 0; i--) {
    const d = dateWindow[i];
    points[i] = {
      date: d,
      label: formatShortDateLabel(d),
      balance: running,
    };
    const dayDelta = deltaByDate.get(d) || 0;
    running = Math.round(running - dayDelta);
  }

  return points;
}
