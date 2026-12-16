'use client';

import React from 'react';
import { ArrowRight, ChevronRight, Receipt } from 'lucide-react';
import type { FinanceAccount, FinanceCategory, FinanceTransaction, MonthlyCommitment } from '@/lib/types';
import { CategoryIcon } from '../CategoryIcon';
import { formatHumanDate } from '@/lib/date-format';
import { FinanceCard } from '../shared/FinanceCard';
import { FinanceAmount } from '../shared/FinancePrivacyContext';

function getTxAmountDisplay(tx: FinanceTransaction) {
  if (tx.type === 'income') return { cls: 'text-emerald-600 dark:text-emerald-400', prefix: '+' };
  if (tx.type === 'investment') return { cls: 'text-violet-600 dark:text-violet-400', prefix: '-' };
  if (tx.type === 'transfer') return { cls: 'text-teal-600 dark:text-teal-400', prefix: '⇄ ' };
  return { cls: 'text-foreground', prefix: '-' };
}

function RecentTransactionRow(params: {
  tx: FinanceTransaction;
  cat?: FinanceCategory;
  acc?: FinanceAccount;
  comm?: MonthlyCommitment;
  onEdit: (tx: FinanceTransaction) => void;
}) {
  const { tx, cat, acc, comm, onEdit } = params;
  const amountDisp = getTxAmountDisplay(tx);

  return (
    <button
      type="button"
      onClick={() => onEdit(tx)}
      className="w-full px-2 py-2.5 flex items-center justify-between gap-3 text-left rounded-lg hover:bg-muted/40 transition-colors"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span
          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
          style={{ backgroundColor: cat ? `${cat.color}16` : 'var(--muted)', color: cat?.color || 'currentColor' }}
        >
          <CategoryIcon name={cat?.icon} className="w-3.5 h-3.5" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-medium text-foreground truncate">{tx.merchantName || tx.title}</p>
            {tx.needsReview && (
              <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 shrink-0">· Review</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground truncate">
            <span>{cat?.name || 'General'}</span>
            <span aria-hidden="true">·</span>
            <span>{acc?.name || 'Account'}</span>
            <span aria-hidden="true">·</span>
            <span>{formatHumanDate(tx.date)}</span>
            {comm && <span className="text-rose-600 dark:text-rose-400 font-medium">· {comm.recipientName}</span>}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <FinanceAmount
          value={tx.amount}
          prefix={amountDisp.prefix}
          className={`text-sm font-semibold ${amountDisp.cls}`}
        />
        <ChevronRight className="w-4 h-4 text-muted-foreground/50" />
      </div>
    </button>
  );
}

export function OverviewRecentTransactions(params: {
  recentTransactions: FinanceTransaction[];
  totalMonthCount: number;
  categoriesMap: Map<string, FinanceCategory>;
  accountsMap: Map<string, FinanceAccount>;
  commitmentsMap: Map<string, MonthlyCommitment>;
  onEditTransaction: (tx: FinanceTransaction) => void;
  onOpenAddTransaction: () => void;
  onOpenActivityTab?: () => void;
}) {
  const {
    recentTransactions,
    totalMonthCount,
    categoriesMap,
    accountsMap,
    commitmentsMap,
    onEditTransaction,
    onOpenAddTransaction,
    onOpenActivityTab,
  } = params;

  return (
    <FinanceCard
      title="Recent Activity"
      subtitle={
        totalMonthCount > 0
          ? `Latest ${recentTransactions.length} of ${totalMonthCount} entries this month`
          : 'No entries this month'
      }
      action={
        onOpenActivityTab ? (
          <button
            type="button"
            onClick={onOpenActivityTab}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <span>View all</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : undefined
      }
    >
      {recentTransactions.length === 0 ? (
        <div className="py-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-muted mx-auto flex items-center justify-center text-muted-foreground">
            <Receipt className="w-4 h-4" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">No entries recorded yet</p>
            <p className="text-xs text-muted-foreground max-w-xs mx-auto">
              Log your first expense, income, or SIP investment to see activity here.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAddTransaction}
            className="inline-flex items-center justify-center h-9 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity"
          >
            Add First Entry
          </button>
        </div>
      ) : (
        <div className="divide-y divide-border/60 -mx-2">
          {recentTransactions.map((tx) => (
            <RecentTransactionRow
              key={tx.id}
              tx={tx}
              cat={categoriesMap.get(tx.categoryId)}
              acc={accountsMap.get(tx.accountId)}
              comm={tx.linkedCommitmentId ? commitmentsMap.get(tx.linkedCommitmentId) : undefined}
              onEdit={onEditTransaction}
            />
          ))}
        </div>
      )}
    </FinanceCard>
  );
}
