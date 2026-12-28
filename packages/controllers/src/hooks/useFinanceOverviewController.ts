import { useCallback, useMemo } from 'react';
import { getIstIsoDate } from '@habitflow/core';
import { usePlatform } from '../platform-context';
import { useFinanceStore } from '../stores/finance-store';

export function useFinanceOverviewController(referenceDate = getIstIsoDate(), todayOnly = false) {
  const { nav, sensory } = usePlatform();

  const selectedMonth = useFinanceStore((s) => s.selectedMonthKey);
  const selectedMonthKey = todayOnly ? referenceDate.slice(0, 7) : selectedMonth;
  const setSelectedMonthKey = useFinanceStore((s) => s.setSelectedMonthKey);
  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const transactions = useFinanceStore((s) => s.transactions);
  const budgets = useFinanceStore((s) => s.budgets);
  const creditCardStatements = useFinanceStore((s) => s.creditCardStatements);
  const debtRecords = useFinanceStore((s) => s.debtRecords);
  const emiTrackers = useFinanceStore((s) => s.emiTrackers);
  const debtInstallments = useFinanceStore((s) => s.debtInstallments);
  const monthlyCommitments = useFinanceStore((s) => s.monthlyCommitments);
  const financeRecurringBills = useFinanceStore((s) => s.financeRecurringBills);
  const financeSipPlans = useFinanceStore((s) => s.financeSipPlans);
  const isLoading = useFinanceStore((s) => s.isLoading);
  const getMonthlySummary = useFinanceStore((s) => s.getMonthlySummary);
  const getNetWorthSummary = useFinanceStore((s) => s.getNetWorthSummary);
  const getUpcomingObligations = useFinanceStore((s) => s.getUpcomingObligations);

  const monthlySummary = useMemo(
    () => getMonthlySummary(selectedMonthKey, referenceDate),
    [selectedMonthKey, referenceDate, transactions, categories, budgets, getMonthlySummary,
      accounts, creditCardStatements, debtRecords, debtInstallments, monthlyCommitments,
      financeRecurringBills, emiTrackers, financeSipPlans]
  );

  const safeToSpend = monthlySummary;

  const netWorth = useMemo(
    () => getNetWorthSummary(),
    [accounts, transactions, creditCardStatements, debtRecords, emiTrackers, financeSipPlans, getNetWorthSummary]
  );

  const upcomingObligations = useMemo(
    () => getUpcomingObligations(referenceDate),
    [referenceDate, transactions, accounts, getUpcomingObligations, monthlyCommitments,
      financeRecurringBills, emiTrackers, financeSipPlans, debtRecords, debtInstallments, creditCardStatements]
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
