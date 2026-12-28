import { calculateNetWorthSummary, getIstIsoDate } from '@habitflow/core';
import type { NetWorthSummary } from '@/lib/types';
import { getCurrentMonthKey, getPreviousMonthKey, type FinanceStore } from '../helpers';

export function computeNetWorthSummary(state: FinanceStore): NetWorthSummary {
  const { accounts, sipPlans, debtRecords, emiTrackers, transactions, creditCardStatements } = state;
  return calculateNetWorthSummary({
    accounts, sipPlans, debtRecords, emiTrackers, transactions, creditCardStatements,
    referenceDate: getIstIsoDate(),
  });
}

function buildMonthKeysWindow(currentMonth: string, months: number): string[] {
  const keys: string[] = [];
  let cursor = currentMonth;
  for (let i = 0; i < months; i++) {
    keys.unshift(cursor);
    cursor = getPreviousMonthKey(cursor);
  }
  return keys;
}

function buildNetDeltaByMonth(state: FinanceStore): Map<string, number> {
  const deltas = new Map<string, number>();
  for (const tx of state.transactions) {
    if (tx.deletedAt) continue;
    const sign = tx.type === 'income' ? 1 : tx.type === 'expense' ? -1 : 0;
    if (sign !== 0) {
      deltas.set(tx.monthKey, (deltas.get(tx.monthKey) || 0) + sign * tx.amount);
    }
  }
  return deltas;
}

function reconstructHistoryMap(
  monthKeys: string[],
  currentMonth: string,
  currentNW: NetWorthSummary,
  netDeltaByMonth: Map<string, number>
) {
  const map = new Map<string, { netWorth: number; totalAssets: number; totalLiabilities: number }>();
  map.set(currentMonth, {
    netWorth: currentNW.netWorth,
    totalAssets: currentNW.totalAssets,
    totalLiabilities: currentNW.totalLiabilities,
  });

  let runningNW = currentNW.netWorth;
  let runningAssets = currentNW.totalAssets;
  for (let i = monthKeys.length - 1; i > 0; i--) {
    const delta = netDeltaByMonth.get(monthKeys[i]) || 0;
    runningNW = Math.round(runningNW - delta);
    runningAssets = Math.max(0, Math.round(runningAssets - delta));
    map.set(monthKeys[i - 1], {
      netWorth: runningNW,
      totalAssets: runningAssets,
      totalLiabilities: currentNW.totalLiabilities,
    });
  }
  return map;
}

function formatMonthShortLabel(mKey: string): string {
  const [yStr, mStr] = mKey.split('-');
  const d = new Date(parseInt(yStr, 10), parseInt(mStr, 10) - 1, 1);
  return d.toLocaleDateString('en-IN', { month: 'short' });
}

export function computeNetWorthHistory(state: FinanceStore, months = 6) {
  const currentMonth = getCurrentMonthKey();
  const currentNW = state.getNetWorthSummary();
  const savedMap = new Map(
    state.netWorthSnapshots.filter((s) => !s.deletedAt).map((s) => [s.monthKey, s])
  );
  const monthKeys = buildMonthKeysWindow(currentMonth, months);
  const reconstructed = reconstructHistoryMap(
    monthKeys,
    currentMonth,
    currentNW,
    buildNetDeltaByMonth(state)
  );

  return monthKeys.map((mKey) => {
    const snap = savedMap.get(mKey);
    const source = snap && mKey !== currentMonth ? snap : reconstructed.get(mKey) || currentNW;
    return {
      monthKey: mKey,
      label: formatMonthShortLabel(mKey),
      netWorth: Math.round(source.netWorth),
      totalAssets: Math.round(source.totalAssets),
      totalLiabilities: Math.round(source.totalLiabilities),
    };
  });
}
