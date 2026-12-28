'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { MonthlyFinanceSummary } from '@/lib/types';
import { FinanceCard } from '../shared/FinanceCard';
import { FinanceAmount } from '../shared/FinancePrivacyContext';

export interface AnomalyAlertItem {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  actionLabel: string;
  actionTarget: string;
  kind?: string;
}

export function OverviewNoticeBanner(params: {
  needsReviewCount: number;
  criticalAnomaly?: AnomalyAlertItem;
  onReviewPending: () => void;
  onAnomalyAction: (alert: AnomalyAlertItem) => void;
}) {
  const { needsReviewCount, criticalAnomaly, onReviewPending, onAnomalyAction } = params;

  if (needsReviewCount <= 0 && !criticalAnomaly) return null;

  const isReview = needsReviewCount > 0;
  const title = isReview
    ? `${needsReviewCount} transaction${needsReviewCount === 1 ? '' : 's'} awaiting review`
    : criticalAnomaly!.title;
  const actionLabel = isReview ? 'Review' : criticalAnomaly!.actionLabel;

  return (
    <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-2.5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
        <p className="text-xs sm:text-sm font-medium text-foreground truncate">
          {title}
          {!isReview && criticalAnomaly?.description ? (
            <span className="text-muted-foreground font-normal ml-1.5 hidden sm:inline">
              · {criticalAnomaly.description}
            </span>
          ) : null}
        </p>
      </div>
      <button
        type="button"
        onClick={() => (isReview ? onReviewPending() : onAnomalyAction(criticalAnomaly!))}
        className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:underline whitespace-nowrap shrink-0"
      >
        <span>{actionLabel}</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function SafeToSpendFormulaDisclosure(params: {
  summary: MonthlyFinanceSummary;
  budgetBase: number;
  fixedUnpaidTotal: number;
}) {
  const { summary } = params;
  const [open, setOpen] = useState(false);
  const limit = summary.dailySpendLimit;
  if (!limit || limit.status === 'setup') return null;

  return (
    <div className="rounded-xl border border-border/60 bg-muted/25 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3 py-2 flex items-center justify-between text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
      >
        <span>Why this amount?</span>
        {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
      </button>
      {open && (
        <div className="px-3 pb-3 pt-2 border-t border-border/50 space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span>Budget limit per day</span>
            {limit.budgetDailyLimit === null ? <span>Set a monthly budget</span> : <FinanceAmount value={limit.budgetDailyLimit} />}
          </div>
          <div className="flex items-center justify-between">
            <span>Cash limit per day {limit.cashThrough ? 'through ' + limit.cashThrough : ''}</span>
            {limit.cashDailyLimit === null ? <span>Confirm spendable balances and payday</span> : <FinanceAmount value={limit.cashDailyLimit} />}
          </div>
          {limit.shortfall > 0 && (
            <div className="flex items-center justify-between">
              <span>Projected shortfall</span>
              <FinanceAmount value={limit.shortfall} />
            </div>
          )}
          {limit.missingSchedule && <p>Confirm recurring bill dates for a complete estimate.</p>}
          {limit.status === 'combined' && <p>The lower daily limit is used.</p>}
        </div>
      )}
    </div>
  );
}

function getPaceStatus(isOverBudget: boolean, isAheadOfPace: boolean) {
  if (isOverBudget) return { label: 'Over budget', cls: 'text-rose-600 dark:text-rose-400', bar: 'bg-rose-500' };
  if (isAheadOfPace) return { label: 'Ahead of pace', cls: 'text-amber-600 dark:text-amber-400', bar: 'bg-amber-500' };
  return { label: 'On pace', cls: 'text-emerald-600 dark:text-emerald-400', bar: 'bg-emerald-500' };
}

export function MonthlyPulseCard(params: {
  summary: MonthlyFinanceSummary;
  hasBudget: boolean;
  budgetBase: number;
  budgetPct: number;
  isOverBudget: boolean;
  isAheadOfPace: boolean;
  fixedUnpaidTotal: number;
  onOpenBudgetModal: () => void;
}) {
  const {
    summary,
    hasBudget,
    budgetBase,
    budgetPct,
    isOverBudget,
    isAheadOfPace,
    fixedUnpaidTotal,
    onOpenBudgetModal,
  } = params;

  const pace = getPaceStatus(isOverBudget, isAheadOfPace);
  const status = summary.dailySpendLimit?.status;
  const hasDailyLimit = status ? status !== 'setup' : budgetBase > 0;
  const dailyLabel = status === 'cash_estimate' ? 'Cash estimate'
    : status === 'budget_estimate' ? 'Budget estimate' : 'Safe to spend today';
  const paceLeftPct = Math.min(99, Math.max(1, summary.dayOfMonthProgressPct));

  return (
    <FinanceCard
      title="Monthly Pulse"
      subtitle={
        budgetBase > 0 ? (
          <span className={pace.cls}>{pace.label}</span>
        ) : (
          'Current month summary'
        )
      }
      action={
        <button
          type="button"
          onClick={onOpenBudgetModal}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <span>{hasBudget ? 'Budgets' : 'Set budget'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      }
      className="flex-1 tour-safe-to-spend"
      bodyClassName="flex flex-col justify-between gap-4"
    >
      <div className="space-y-3">
        <div>
          <span className="text-xs text-muted-foreground block">
            {hasDailyLimit ? dailyLabel : 'Spent this month'}
          </span>
          <div className="flex items-baseline gap-2 mt-0.5">
            <FinanceAmount
              value={hasDailyLimit ? summary.safeToSpendDaily : summary.totalSpent}
              className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground"
            />
            {hasDailyLimit && (
              <span className="text-xs text-muted-foreground">
                / day
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {!hasDailyLimit && 'Set a budget or confirm your spendable balances and payday.'}
          </p>
        </div>

        {hasBudget && (
          <div className="space-y-1.5">
            <div className="relative h-1.5 w-full rounded-full bg-muted overflow-visible">
              <div
                style={{ width: `${budgetPct}%` }}
                className={`h-full rounded-full transition-all duration-300 ${pace.bar}`}
              />
              <div
                style={{ left: `${paceLeftPct}%` }}
                title={`Month elapsed: ${summary.dayOfMonthProgressPct}%`}
                className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-foreground/70 rounded-full"
              />
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                <FinanceAmount value={summary.totalSpent} className="font-medium text-foreground" />
                {' '}of{' '}
                <FinanceAmount value={summary.monthlyBudget} /> ({budgetPct}%)
              </span>
              <span className="tabular-nums">Day pace {summary.dayOfMonthProgressPct}%</span>
            </div>
          </div>
        )}

        <SafeToSpendFormulaDisclosure
          summary={summary}
          budgetBase={budgetBase}
          fixedUnpaidTotal={fixedUnpaidTotal}
        />
      </div>

      {summary.cashSavings !== undefined && (
        <div className="grid grid-cols-3 gap-3 border-t border-border/60 pt-3 text-xs">
          {[
            ['Total savings', summary.netSavings, summary.savingsRate],
            ['Cash savings', summary.cashSavings, summary.cashSavingsRate],
            ['Invested', summary.totalInvested, summary.investmentRate],
          ].map(([label, amount, rate]) => (
            <div key={label}>
              <p className="text-muted-foreground">{label}{summary.totalIncome > 0 ? ' · ' + rate + '%' : ''}</p>
              <FinanceAmount value={Number(amount)} className="font-semibold" />
            </div>
          ))}
        </div>
      )}
      <div className="grid grid-cols-3 gap-3 pt-3.5 border-t border-border/60">
        <div>
          <span className="text-xs text-muted-foreground block">Income</span>
          <FinanceAmount
            value={summary.totalIncome}
            className="text-sm font-semibold text-emerald-600 dark:text-emerald-400"
          />
        </div>
        <div>
          <span className="text-xs text-muted-foreground block">Spent</span>
          <FinanceAmount value={summary.totalSpent} className="text-sm font-semibold text-foreground" />
        </div>
        <div>
          <span className="text-xs text-muted-foreground block">Invested</span>
          <FinanceAmount
            value={summary.totalInvested}
            className="text-sm font-semibold text-violet-600 dark:text-violet-400"
          />
        </div>
      </div>
    </FinanceCard>
  );
}
