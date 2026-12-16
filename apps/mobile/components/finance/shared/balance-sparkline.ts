import { getIstIsoDate, type FinanceAccount, type FinanceTransaction } from '@habitflow/core';

export interface DailyBalancePoint {
  date: string;
  label: string;
  balance: number;
}

export interface SparklineSvgPaths {
  linePath: string;
  areaPath: string;
  startLabel: string;
  endLabel: string;
}

const LIQUID_ACCOUNT_TYPES = new Set<FinanceAccount['type']>(['bank', 'upi', 'cash', 'wallet']);

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function parseIsoParts(isoDate: string): { year: number; month: number; day: number } {
  const [yStr, mStr, dStr] = isoDate.split('-');
  return {
    year: Number.parseInt(yStr, 10) || 2026,
    month: Number.parseInt(mStr, 10) || 1,
    day: Number.parseInt(dStr, 10) || 1,
  };
}

function addDaysIso(baseIso: string, deltaDays: number): string {
  const { year, month, day } = parseIsoParts(baseIso);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortDateLabel(isoDate: string): string {
  const { month, day } = parseIsoParts(isoDate);
  const monthLabel = SHORT_MONTHS[Math.max(0, Math.min(11, month - 1))];
  return `${day} ${monthLabel}`;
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

export function buildMobileLiquidBalanceSeries(
  currentLiquidBalance: number,
  transactions: FinanceTransaction[],
  accounts: FinanceAccount[],
  days = 30,
  todayIso?: string
): DailyBalancePoint[] {
  const safeDays = Math.max(2, days);
  const endDate = todayIso || getIstIsoDate();
  const liquidIds = new Set(
    accounts
      .filter(
        (a) =>
          !a.deletedAt &&
          !a.archived &&
          a.includeInNetWorth !== false &&
          LIQUID_ACCOUNT_TYPES.has(a.type)
      )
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

export function buildSparklineSvgPaths(
  points: DailyBalancePoint[],
  width: number,
  height: number,
  padY = 8
): SparklineSvgPaths {
  const safeW = Math.max(20, width);
  const safeH = Math.max(24, height);

  if (points.length === 0) {
    const midY = (safeH * 0.55).toFixed(1);
    return {
      linePath: `M 0 ${midY} L ${safeW.toFixed(1)} ${midY}`,
      areaPath: `M 0 ${midY} L ${safeW.toFixed(1)} ${midY} L ${safeW.toFixed(1)} ${safeH.toFixed(1)} L 0 ${safeH.toFixed(1)} Z`,
      startLabel: '',
      endLabel: '',
    };
  }

  if (points.length === 1) {
    const midY = (safeH * 0.55).toFixed(1);
    return {
      linePath: `M 0 ${midY} L ${safeW.toFixed(1)} ${midY}`,
      areaPath: `M 0 ${midY} L ${safeW.toFixed(1)} ${midY} L ${safeW.toFixed(1)} ${safeH.toFixed(1)} L 0 ${safeH.toFixed(1)} Z`,
      startLabel: points[0].label,
      endLabel: points[0].label,
    };
  }

  let min = Infinity;
  let max = -Infinity;
  for (const pt of points) {
    if (pt.balance < min) min = pt.balance;
    if (pt.balance > max) max = pt.balance;
  }

  const span = max - min;
  const usableH = Math.max(4, safeH - padY * 2);

  const coords = points.map((pt, idx) => {
    const x = (idx / (points.length - 1)) * safeW;
    const y = span === 0 ? safeH * 0.55 : padY + (1 - (pt.balance - min) / span) * usableH;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  const lineParts = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`);
  const linePath = lineParts.join(' ');
  const last = coords[coords.length - 1];
  const first = coords[0];
  const areaPath = `${linePath} L ${last.x} ${safeH.toFixed(1)} L ${first.x} ${safeH.toFixed(1)} Z`;

  return {
    linePath,
    areaPath,
    startLabel: points[0].label,
    endLabel: points[points.length - 1].label,
  };
}
