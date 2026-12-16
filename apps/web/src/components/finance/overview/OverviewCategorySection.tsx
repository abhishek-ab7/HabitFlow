'use client';

import React from 'react';
import { ArrowRight, PieChart as PieChartIcon } from 'lucide-react';
import type { MonthlyFinanceSummary } from '@/lib/types';
import { CategoryIcon } from '../CategoryIcon';
import { FinanceCard } from '../shared/FinanceCard';
import { FinanceAmount } from '../shared/FinancePrivacyContext';

type CategoryBreakdownItem = MonthlyFinanceSummary['categoryBreakdown'][number];

function getCategoryRowStyle(status: CategoryBreakdownItem['status'], isAhead: boolean) {
  if (status === 'exceeded') return { text: 'text-rose-600 dark:text-rose-400', bar: 'bg-rose-500' };
  if (isAhead || status === 'warning') return { text: 'text-amber-600 dark:text-amber-400', bar: 'bg-amber-500' };
  return { text: 'text-muted-foreground', bar: 'bg-emerald-500' };
}

function TopCategoryRow(params: {
  item: CategoryBreakdownItem;
  dayProgressPct: number;
  onSelect: (categoryId: string) => void;
}) {
  const { item, dayProgressPct, onSelect } = params;
  const rawPct = item.budgetLimit > 0 ? Math.round((item.spent / item.budgetLimit) * 100) : 0;
  const barWidth = item.budgetLimit > 0 ? Math.min(100, rawPct) : Math.min(100, item.percentageOfTotalSpend);
  const isAhead = item.budgetLimit > 0 && item.status !== 'exceeded' && (item.paceDiffPercentage || 0) > 10;
  const style = getCategoryRowStyle(item.status, isAhead);
  const paceLeft = Math.min(99, Math.max(1, dayProgressPct));

  return (
    <button
      type="button"
      onClick={() => onSelect(item.category.id)}
      className="w-full text-left space-y-1.5 rounded-xl px-2 py-2 -mx-2 hover:bg-muted/40 transition-colors"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
            style={{ backgroundColor: `${item.category.color}16`, color: item.category.color }}
          >
            <CategoryIcon name={item.category.icon} className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <span className="text-sm font-medium text-foreground truncate block">
              {item.category.name}
            </span>
            <span className={`text-xs block ${style.text}`}>
              {item.budgetLimit <= 0 ? (
                `${item.percentageOfTotalSpend}% of spend`
              ) : item.status === 'exceeded' ? (
                <>
                  Over by <FinanceAmount value={Math.max(0, item.spent - item.budgetLimit)} />
                </>
              ) : isAhead ? (
                `Ahead of pace (+${item.paceDiffPercentage}%)`
              ) : (
                <>
                  <FinanceAmount value={Math.max(0, item.budgetLimit - item.spent)} /> left
                </>
              )}
            </span>
          </div>
        </div>

        <div className="text-right shrink-0 text-xs sm:text-sm tabular-nums">
          <FinanceAmount value={item.spent} className="font-semibold text-foreground" />
          {item.budgetLimit > 0 && (
            <span className="text-muted-foreground">
              {' / '}
              <FinanceAmount value={item.budgetLimit} />
            </span>
          )}
        </div>
      </div>

      <div className="relative h-1.5 w-full rounded-full bg-muted overflow-visible">
        <div
          style={{ width: `${barWidth}%` }}
          className={`h-full rounded-full transition-all duration-300 ${style.bar}`}
        />
        {item.budgetLimit > 0 && (
          <div
            style={{ left: `${paceLeft}%` }}
            title={`Ideal pace: ${dayProgressPct}%`}
            className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-foreground/70 rounded-full"
          />
        )}
      </div>
    </button>
  );
}

export function OverviewCategorySection(params: {
  budgetedCategories: CategoryBreakdownItem[];
  dayOfMonthProgressPct: number;
  onSelectCategory: (categoryId: string) => void;
  onOpenBudgetModal: (focusCategoryId?: string) => void;
}) {
  const { budgetedCategories, dayOfMonthProgressPct, onSelectCategory, onOpenBudgetModal } = params;
  const topFive = budgetedCategories.slice(0, 5);

  return (
    <FinanceCard
      title="Top Categories"
      subtitle="Spending vs monthly limits"
      action={
        <button
          type="button"
          onClick={() => onOpenBudgetModal()}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <span>Budgets</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      }
    >
      {topFive.length === 0 ? (
        <button
          type="button"
          onClick={() => onOpenBudgetModal()}
          className="w-full min-h-[72px] rounded-xl border border-dashed border-border/80 px-4 py-4 flex items-center gap-3 text-left hover:bg-muted/30 transition-colors"
        >
          <span className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center text-muted-foreground shrink-0">
            <PieChartIcon className="w-4 h-4" />
          </span>
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-foreground">Set category spending limits</p>
            <p className="text-xs text-muted-foreground">
              Track monthly caps for Food, Groceries, Shopping &amp; more.
            </p>
          </div>
        </button>
      ) : (
        <div className="space-y-2">
          {topFive.map((item) => (
            <TopCategoryRow
              key={item.category.id}
              item={item}
              dayProgressPct={dayOfMonthProgressPct}
              onSelect={onSelectCategory}
            />
          ))}
        </div>
      )}
    </FinanceCard>
  );
}
