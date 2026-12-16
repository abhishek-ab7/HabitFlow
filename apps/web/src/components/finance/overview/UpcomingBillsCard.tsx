'use client';

import React from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import type { FinancialObligationItem } from '@/lib/types';
import { FinanceCard } from '../shared/FinanceCard';
import { FinanceAmount } from '../shared/FinancePrivacyContext';

interface UpcomingBillsCardProps {
  items: FinancialObligationItem[];
  totalDue: number;
  onQuickPay: (item: FinancialObligationItem) => void;
  onViewAll: () => void;
}

const ACTION_LABELS: Record<FinancialObligationItem['type'], string> = {
  bill: 'Pay',
  emi: 'Pay',
  sip: 'Log SIP',
  commitment: 'Settle',
  credit_card: 'View',
  debt: 'View',
};

function formatDueText(item: FinancialObligationItem): { text: string; tone: string } {
  if (item.isOverdue) {
    return {
      text: `${Math.abs(item.daysUntilDue)}d overdue`,
      tone: 'text-rose-600 dark:text-rose-400',
    };
  }
  if (item.daysUntilDue === 0) {
    return {
      text: 'Due today',
      tone: 'text-amber-600 dark:text-amber-400',
    };
  }
  if (item.daysUntilDue <= 3) {
    return {
      text: `In ${item.daysUntilDue}d`,
      tone: 'text-amber-600 dark:text-amber-400',
    };
  }
  return {
    text: `In ${item.daysUntilDue}d`,
    tone: 'text-muted-foreground',
  };
}

export function UpcomingBillsCard({
  items,
  totalDue,
  onQuickPay,
  onViewAll,
}: UpcomingBillsCardProps) {
  const visibleItems = items.slice(0, 4);

  return (
    <FinanceCard
      title="Upcoming Bills & Plans"
      className="flex-1"
      subtitle={
        items.length > 0 ? (
          <span>
            {items.length} due in 30d · <FinanceAmount value={totalDue} className="font-medium text-foreground" />
          </span>
        ) : (
          'Next 30 days'
        )
      }
      action={
        <button
          type="button"
          onClick={onViewAll}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <span>View all</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      }
    >
      {visibleItems.length === 0 ? (
        <div className="h-full flex items-center justify-center py-6">
          <p className="inline-flex items-center gap-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>All caught up for the next 30 days</span>
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border/60 -mx-2">
          {visibleItems.map((item) => {
            const due = formatDueText(item);
            return (
              <div
                key={item.id}
                className="px-2 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-medium text-foreground truncate">{item.title}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    <span className={due.tone}>{due.text}</span>
                    {item.subtitle ? ` · ${item.subtitle}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <FinanceAmount value={item.amount} className="text-sm font-semibold text-foreground" />
                  <button
                    type="button"
                    onClick={() => onQuickPay(item)}
                    className="h-7 px-2.5 rounded-lg border border-border/80 bg-background hover:bg-muted text-xs font-medium text-foreground transition-colors whitespace-nowrap"
                  >
                    {ACTION_LABELS[item.type]}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </FinanceCard>
  );
}
