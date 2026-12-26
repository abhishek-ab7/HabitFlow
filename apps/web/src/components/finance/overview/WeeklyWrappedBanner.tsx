'use client';

import React, { useMemo } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { buildWeeklyWrappedDeck, getAvailableWrappedWeeks } from '@habitflow/core';
import { useFinanceStore } from '@/lib/stores/finance-store';
import { FinanceAmount } from '../shared/FinancePrivacyContext';

interface WeeklyWrappedBannerProps {
  onOpenWrapped: () => void;
}

export function WeeklyWrappedBanner({ onOpenWrapped }: WeeklyWrappedBannerProps) {
  const transactions = useFinanceStore((s) => s.transactions);
  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);

  const teaser = useMemo(() => {
    const weeks = getAvailableWrappedWeeks(transactions, undefined, 2);
    const activeWeek = weeks[0]?.txCount ? weeks[0] : weeks[1] ?? weeks[0];
    if (!activeWeek) return null;

    const deck = buildWeeklyWrappedDeck({
      weekStartIso: activeWeek.weekStartIso,
      weekEndIso: activeWeek.weekEndIso,
      transactions,
      categories,
      accounts,
    });

    return {
      label: activeWeek.label,
      periodLabel: deck.periodLabel,
      totalSpent: deck.slide1.totalSpent,
      noSpendDaysCount: deck.slide3.noSpendDaysCount,
      personaBadge: deck.slide5.personaBadge,
      hasData: deck.hasData,
    };
  }, [transactions, categories, accounts]);

  return (
    <section className="rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/8 via-card to-emerald-500/8 px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-sm font-semibold text-foreground">Weekly Wrapped</h2>
            {teaser && teaser.hasData && (
              <span className="px-2 py-0.5 rounded-full bg-primary/12 text-primary text-[11px] font-semibold">
                {teaser.personaBadge}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground truncate">
            {teaser && teaser.hasData ? (
              <>
                {teaser.label} ({teaser.periodLabel}) ·{' '}
                <FinanceAmount value={teaser.totalSpent} className="font-medium text-foreground" /> spent ·{' '}
                {teaser.noSpendDaysCount} no-spend {teaser.noSpendDaysCount === 1 ? 'day' : 'days'}
              </>
            ) : (
              'Your 6-slide weekly spend, no-spend streak & Life OS story deck'
            )}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenWrapped}
        className="h-9 px-3.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
      >
        <span>Open Weekly Wrapped</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </section>
  );
}
