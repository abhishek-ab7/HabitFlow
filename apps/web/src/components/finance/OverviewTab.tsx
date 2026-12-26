'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useFinanceStore } from '@/lib/stores/finance-store';
import type { FinanceTransaction, FinancialObligationItem } from '@/lib/types';
import { useFeedback } from '@/hooks/use-feedback';
import { toast } from 'sonner';
import { buildDailyLiquidBalanceSeries } from './shared/balance-sparkline';
import { BalanceHeroCard } from './overview/BalanceHeroCard';
import { TopAccountsCard } from './overview/TopAccountsCard';
import { UpcomingBillsCard } from './overview/UpcomingBillsCard';
import { MonthlyPulseCard, OverviewNoticeBanner, type AnomalyAlertItem } from './overview/OverviewAlertsAndHero';
import { OverviewCategorySection } from './overview/OverviewCategorySection';
import { OverviewRecentTransactions } from './overview/OverviewRightColumn';
import { QuickCaptureStrip } from './overview/QuickCaptureStrip';
import { WeeklyWrappedBanner } from './overview/WeeklyWrappedBanner';
import { OverviewSavingsGoalsCard } from './overview/OverviewSavingsGoalsCard';

interface OverviewTabProps {
  onEditTransaction: (tx: FinanceTransaction) => void;
  onOpenBudgetModal: (focusCategoryId?: string) => void;
  onOpenTrackersTab: () => void;
  onOpenSavingsTab?: () => void;
  onOpenAccountsTab?: () => void;
  onOpenActivityTab?: (categoryId?: string) => void;
  onOpenAddTransaction: () => void;
  onOpenBatchScan?: () => void;
  onOpenWeeklyWrapped?: () => void;
}

function useOverviewViewModel() {
  const selectedMonth = useFinanceStore((s) => s.selectedMonth);
  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const budgets = useFinanceStore((s) => s.budgets);
  const commitments = useFinanceStore((s) => s.commitments);
  const transactions = useFinanceStore((s) => s.transactions);
  const recurringBills = useFinanceStore((s) => s.recurringBills);
  const emiTrackers = useFinanceStore((s) => s.emiTrackers);
  const sipPlans = useFinanceStore((s) => s.sipPlans);
  const debtRecords = useFinanceStore((s) => s.debtRecords);
  const debtInstallments = useFinanceStore((s) => s.debtInstallments);
  const creditCardStatements = useFinanceStore((s) => s.creditCardStatements);

  const getMonthlySummary = useFinanceStore((s) => s.getMonthlySummary);
  const getNetWorthSummary = useFinanceStore((s) => s.getNetWorthSummary);
  const getNetWorthHistory = useFinanceStore((s) => s.getNetWorthHistory);
  const getCreditCardSummary = useFinanceStore((s) => s.getCreditCardSummary);
  const getUpcomingFinancialObligations = useFinanceStore((s) => s.getUpcomingFinancialObligations);
  const getFilteredTransactions = useFinanceStore((s) => s.getFilteredTransactions);
  const getSpendingAnomalies = useFinanceStore((s) => s.getSpendingAnomalies);

  const summary = useMemo(
    () => getMonthlySummary(selectedMonth),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      getMonthlySummary,
      selectedMonth,
      transactions,
      budgets,
      categories,
      commitments,
      emiTrackers,
      debtRecords,
      debtInstallments,
      recurringBills,
      sipPlans,
    ]
  );

  const netWorth = useMemo(
    () => getNetWorthSummary(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [getNetWorthSummary, accounts, transactions, creditCardStatements, sipPlans, debtRecords, emiTrackers]
  );

  const netWorthHistory = useMemo(
    () => getNetWorthHistory(6),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [getNetWorthHistory, accounts, transactions, creditCardStatements, netWorth.netWorth]
  );

  const liquidSeries = useMemo(
    () => buildDailyLiquidBalanceSeries(netWorth.liquidAssets, transactions, accounts, 30),
    [netWorth.liquidAssets, transactions, accounts]
  );

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.deletedAt && !a.archived),
    [accounts]
  );

  const cardOutstandingMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const acc of activeAccounts) {
      if (acc.type === 'credit_card') {
        const ccSummary = getCreditCardSummary(acc.id);
        map.set(acc.id, ccSummary ? ccSummary.totalOutstanding : Math.max(0, -acc.balance));
      }
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAccounts, getCreditCardSummary, transactions, creditCardStatements]);

  const anomalies = useMemo(
    () => getSpendingAnomalies(selectedMonth),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [getSpendingAnomalies, selectedMonth, transactions, accounts, categories, debtRecords, recurringBills, creditCardStatements]
  );

  const upcoming30d = useMemo(
    () => getUpcomingFinancialObligations(30),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [getUpcomingFinancialObligations, emiTrackers, transactions, commitments, debtRecords, debtInstallments, recurringBills, accounts, creditCardStatements]
  );

  const allMonthTransactions = getFilteredTransactions(selectedMonth);
  const hasBudget = summary.monthlyBudget > 0;
  const budgetBase = hasBudget
    ? summary.monthlyBudget
    : summary.expectedIncome > 0
      ? summary.expectedIncome
      : summary.totalIncome;
  const budgetPct = hasBudget
    ? Math.min(100, Math.round((summary.totalSpent / summary.monthlyBudget) * 100))
    : 0;
  const isOverBudget = hasBudget && summary.totalSpent > summary.monthlyBudget;

  return {
    selectedMonth,
    summary,
    netWorth,
    netWorthHistory,
    liquidSeries,
    activeAccounts,
    cardOutstandingMap,
    criticalAnomaly: anomalies.find((a) => a.severity === 'critical'),
    upcoming30d,
    upcomingTotal: upcoming30d.reduce((acc, item) => acc + item.amount, 0),
    allMonthCount: allMonthTransactions.length,
    recentTransactions: allMonthTransactions.slice(0, 5),
    categoriesMap: new Map(categories.map((c) => [c.id, c])),
    accountsMap: new Map(accounts.map((a) => [a.id, a])),
    commitmentsMap: new Map(commitments.map((c) => [c.id, c])),
    hasBudget,
    budgetBase,
    budgetPct,
    isOverBudget,
    isAheadOfPace: hasBudget && !isOverBudget && budgetPct > summary.dayOfMonthProgressPct + 8,
    budgetedCategories: summary.categoryBreakdown.filter((item) => item.budgetLimit > 0 || item.spent > 0),
    fixedUnpaidTotal:
      summary.remainingUnpaidEmis +
      summary.remainingUnpaidCommitments +
      summary.remainingUnpaidBills +
      summary.plannedDebtInstallmentsDue,
  };
}

export function OverviewTab({
  onEditTransaction,
  onOpenBudgetModal,
  onOpenTrackersTab,
  onOpenSavingsTab,
  onOpenAccountsTab,
  onOpenActivityTab,
  onOpenAddTransaction,
  onOpenBatchScan,
  onOpenWeeklyWrapped,
}: OverviewTabProps) {
  const setFilters = useFinanceStore((s) => s.setFilters);
  const payRecurringBill = useFinanceStore((s) => s.payRecurringBill);
  const payMonthlyEmi = useFinanceStore((s) => s.payMonthlyEmi);
  const payMonthlySip = useFinanceStore((s) => s.payMonthlySip);
  const settleCommitmentBalance = useFinanceStore((s) => s.settleCommitmentBalance);

  const feedback = useFeedback();
  const vm = useOverviewViewModel();

  const handleCategoryDrilldown = (categoryId: string) => {
    setFilters({ categoryId });
    onOpenActivityTab?.(categoryId);
  };

  const handleReviewPending = () => {
    setFilters({ needsReview: 'only_review' });
    onOpenActivityTab?.();
  };

  const handleAlertAction = (alert: AnomalyAlertItem) => {
    if (alert.actionTarget === 'activity') {
      if (alert.kind === 'review_backlog') setFilters({ needsReview: 'only_review' });
      onOpenActivityTab?.();
    } else if (alert.actionTarget === 'trackers') {
      onOpenTrackersTab();
    } else if (alert.actionTarget === 'budgets') {
      onOpenBudgetModal();
    }
  };

  const handleQuickPayObligation = async (item: FinancialObligationItem) => {
    const isDirectPay = item.type !== 'credit_card' && item.type !== 'debt';
    if (isDirectPay) feedback.coin();
    else feedback.tap();

    if (item.type === 'bill') {
      if (await payRecurringBill(item.sourceId)) toast.success(`Paid ${item.title}`);
      return;
    }
    if (item.type === 'emi') {
      if (await payMonthlyEmi(item.sourceId)) toast.success(`Paid ${item.title}`);
      return;
    }
    if (item.type === 'sip') {
      if (await payMonthlySip(item.sourceId)) toast.success(`Invested ${item.title}`);
      return;
    }
    if (item.type === 'commitment') {
      if (await settleCommitmentBalance(item.sourceId, undefined, vm.selectedMonth)) {
        toast.success(`Settled ${item.title}`);
      }
      return;
    }
    onOpenTrackersTab();
  };

  return (
    <div className="space-y-5">
      <OverviewNoticeBanner
        needsReviewCount={vm.summary.needsReviewCount}
        criticalAnomaly={vm.criticalAnomaly}
        onReviewPending={handleReviewPending}
        onAnomalyAction={handleAlertAction}
      />

      <QuickCaptureStrip
        onOpenBatchScan={onOpenBatchScan ?? (() => {})}
        onOpenAddTransaction={onOpenAddTransaction}
      />

      <WeeklyWrappedBanner onOpenWrapped={onOpenWeeklyWrapped ?? (() => {})} />

      {/* Row 1: Balance Hero + Top Accounts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 flex flex-col">
          <BalanceHeroCard
            netWorth={vm.netWorth}
            summary={vm.summary}
            liquidSeries={vm.liquidSeries}
            netWorthHistory={vm.netWorthHistory}
          />
        </div>
        <div className="lg:col-span-5 flex flex-col">
          <TopAccountsCard
            accounts={vm.activeAccounts}
            cardOutstandingMap={vm.cardOutstandingMap}
            onViewAllAccounts={() => onOpenAccountsTab?.()}
          />
        </div>
      </div>

      {/* Row 2: Monthly Pulse + Upcoming Bills */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-6 flex flex-col">
          <MonthlyPulseCard
            summary={vm.summary}
            hasBudget={vm.hasBudget}
            budgetBase={vm.budgetBase}
            budgetPct={vm.budgetPct}
            isOverBudget={vm.isOverBudget}
            isAheadOfPace={vm.isAheadOfPace}
            fixedUnpaidTotal={vm.fixedUnpaidTotal}
            onOpenBudgetModal={() => onOpenBudgetModal()}
          />
        </div>
        <div className="lg:col-span-6 flex flex-col">
          <UpcomingBillsCard
            items={vm.upcoming30d}
            totalDue={vm.upcomingTotal}
            onQuickPay={handleQuickPayObligation}
            onViewAll={onOpenTrackersTab}
          />
        </div>
      </div>

      <OverviewSavingsGoalsCard onOpenSavingsTab={onOpenSavingsTab ?? onOpenTrackersTab} />

      {/* Row 3: Top Categories + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5">
          <OverviewCategorySection
            budgetedCategories={vm.budgetedCategories}
            dayOfMonthProgressPct={vm.summary.dayOfMonthProgressPct}
            onSelectCategory={handleCategoryDrilldown}
            onOpenBudgetModal={onOpenBudgetModal}
          />
        </div>
        <div className="lg:col-span-7">
          <OverviewRecentTransactions
            recentTransactions={vm.recentTransactions}
            totalMonthCount={vm.allMonthCount}
            categoriesMap={vm.categoriesMap}
            accountsMap={vm.accountsMap}
            commitmentsMap={vm.commitmentsMap}
            onEditTransaction={onEditTransaction}
            onOpenAddTransaction={onOpenAddTransaction}
            onOpenActivityTab={onOpenActivityTab ? () => onOpenActivityTab() : undefined}
          />
        </div>
      </div>

      <div className="flex justify-end pt-1">
        <Link
          href="/analytics?tab=finance"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <span>Deep Analytics (Forecast, Cash Flow &amp; Trends)</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
