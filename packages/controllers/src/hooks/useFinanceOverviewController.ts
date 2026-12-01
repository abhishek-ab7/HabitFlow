import { useCallback, useMemo } from 'react';
import { getIstIsoDate } from '@habitflow/core';
import { usePlatform } from '../platform-context';
import { useFinanceStore } from '../stores/finance-store';

export function useFinanceOverviewController(referenceDate = getIstIsoDate()) {
  const { nav, sensory } = usePlatform();

  const selectedMonthKey = useFinanceStore((s) => s.selectedMonthKey);
  const setSelectedMonthKey = useFinanceStore((s) => s.setSelectedMonthKey);
  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const transactions = useFinanceStore((s) => s.transactions);
  const budgets = useFinanceStore((s) => s.budgets);
  const isLoading = useFinanceStore((s) => s.isLoading);
  const getMonthlySummary = useFinanceStore((s) => s.getMonthlySummary);
  const getSafeToSpend = useFinanceStore((s) => s.getSafeToSpend);
  const getNetWorthSummary = useFinanceStore((s) => s.getNetWorthSummary);
  const getUpcomingObligations = useFinanceStore((s) => s.getUpcomingObligations);

  const monthlySummary = useMemo(
    () => getMonthlySummary(selectedMonthKey, referenceDate),
    [selectedMonthKey, referenceDate, transactions, categories, budgets, getMonthlySummary]
  );

  const safeToSpend = useMemo(
    () => getSafeToSpend(selectedMonthKey, referenceDate),
    [selectedMonthKey, referenceDate, transactions, categories, budgets, getSafeToSpend]
  );

  const netWorth = useMemo(
    () => getNetWorthSummary(),
    [accounts, getNetWorthSummary]
  );

  const upcomingObligations = useMemo(
    () => getUpcomingObligations(referenceDate),
    [referenceDate, transactions, accounts, getUpcomingObligations]
  );

  const recentTransactions = useMemo(
    () =>
      transactions
        .filter((t) => t.monthKey === selectedMonthKey)
        .slice(0, 10),
    [transactions, selectedMonthKey]
  );

  const openFinanceScreen = useCallback(
    (path = '/finance') => {
      sensory.trigger('tap');
      nav.push(path);
    },
    [nav, sensory]
  );

  const changeMonth = useCallback(
    (monthKey: string) => {
      sensory.trigger('tap');
      setSelectedMonthKey(monthKey);
    },
    [sensory, setSelectedMonthKey]
  );

  return {
    selectedMonthKey,
    changeMonth,
    isLoading,
    accounts,
    categories,
    monthlySummary,
    safeToSpend,
    netWorth,
    upcomingObligations,
    recentTransactions,
    openFinanceScreen,
  };
}
