'use client';

import React, { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  HeartHandshake,
  Landmark,
  List,
  PiggyBank,
  Repeat,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useFinanceStore } from '@/lib/stores/finance-store';
import { useGoalStore } from '@/lib/stores/goal-store';
import type { FinancialObligationItem } from '@/lib/types';
import { useFeedback } from '@/hooks/use-feedback';
import { toast } from 'sonner';
import { FinanceAmount } from './shared/FinancePrivacyContext';
import { isFinanceSavingsGoal } from './trackers/SavingsGoalsSection';

const SectionFallback = () => (
  <div className="h-44 rounded-2xl border border-border/70 bg-card animate-pulse" />
);

const BillCalendarView = dynamic(
  () => import('./trackers/BillCalendarView').then((m) => ({ default: m.BillCalendarView })),
  { ssr: false, loading: SectionFallback }
);
const CommitmentsSection = dynamic(
  () => import('./trackers/CommitmentsSection').then((m) => ({ default: m.CommitmentsSection })),
  { ssr: false, loading: SectionFallback }
);
const BillsSubsSection = dynamic(
  () => import('./trackers/BillsSubsSection').then((m) => ({ default: m.BillsSubsSection })),
  { ssr: false, loading: SectionFallback }
);
const SmartRulesSection = dynamic(
  () => import('./SmartRulesSection').then((m) => ({ default: m.SmartRulesSection })),
  { ssr: false, loading: SectionFallback }
);
const SipsSection = dynamic(
  () => import('./trackers/SipsSection').then((m) => ({ default: m.SipsSection })),
  { ssr: false, loading: SectionFallback }
);
const FriendsDebtSection = dynamic(
  () => import('./trackers/FriendsDebtSection').then((m) => ({ default: m.FriendsDebtSection })),
  { ssr: false, loading: SectionFallback }
);
const EmisPayoffSection = dynamic(
  () => import('./trackers/EmisPayoffSection').then((m) => ({ default: m.EmisPayoffSection })),
  { ssr: false, loading: SectionFallback }
);
const SavingsGoalsSection = dynamic(
  () => import('./trackers/SavingsGoalsSection').then((m) => ({ default: m.SavingsGoalsSection })),
  { ssr: false, loading: SectionFallback }
);

export type TrackerCategory = 'all' | 'bills' | 'emis' | 'sips' | 'commitments' | 'friends' | 'savings';

interface TrackersTabProps {
  onLogOffsetExpense: (commitmentId: string) => void;
  initialCategory?: TrackerCategory;
}

const OBLIGATION_CTA_LABELS: Record<FinancialObligationItem['type'], string> = {
  sip: 'Log SIP',
  commitment: 'Settle',
  credit_card: 'View',
  debt: 'View',
  bill: 'Pay',
  emi: 'Pay',
};

function formatDueBadge(item: FinancialObligationItem): { label: string; cls: string } {
  if (item.isOverdue) {
    return { label: `${Math.abs(item.daysUntilDue)}d overdue`, cls: 'text-rose-600 dark:text-rose-400' };
  }
  if (item.daysUntilDue === 0) {
    return { label: 'Due today', cls: 'text-amber-600 dark:text-amber-400' };
  }
  if (item.daysUntilDue <= 3) {
    return { label: `In ${item.daysUntilDue}d`, cls: 'text-amber-600 dark:text-amber-400' };
  }
  return { label: `In ${item.daysUntilDue}d`, cls: 'text-muted-foreground' };
}

function DueSoonSection({
  items,
  onPay,
}: {
  items: FinancialObligationItem[];
  onPay: (item: FinancialObligationItem) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-border/80 bg-card px-5 py-4 flex items-center gap-2.5">
        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <p className="text-xs sm:text-sm font-medium text-foreground">
          All bills, EMIs, SIPs, and commitments for the next 30 days are settled.
        </p>
      </div>
    );
  }

  const visible = expanded ? items : items.slice(0, 5);

  return (
    <section className="rounded-2xl border border-border/80 bg-card p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">Due Soon (Next 30d)</h2>
        {items.length > 5 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            {expanded ? 'Show top 5' : `Show all (${items.length})`}
          </button>
        )}
      </div>

      <div className="divide-y divide-border/60 -mx-2">
        {visible.map((item) => {
          const due = formatDueBadge(item);
          return (
            <div key={item.id} className="px-2 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-medium text-foreground truncate">{item.title}</p>
                <p className="text-xs text-muted-foreground truncate">
                  <span className={`font-medium ${due.cls}`}>{due.label}</span>
                  {item.subtitle ? ` · ${item.subtitle}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <FinanceAmount value={item.amount} className="text-sm font-semibold text-foreground" />
                <button
                  type="button"
                  onClick={() => onPay(item)}
                  className="h-7 px-2.5 rounded-lg border border-border/80 bg-background hover:bg-muted text-xs font-medium text-foreground transition-colors whitespace-nowrap"
                >
                  {OBLIGATION_CTA_LABELS[item.type]}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function CollapsibleTrackerSection({
  title,
  count,
  icon: Icon,
  defaultOpen,
  forceOpen,
  children,
}: {
  title: string;
  count: number;
  icon: React.ComponentType<{ className?: string }>;
  defaultOpen: boolean;
  forceOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const isOpen = forceOpen ? true : open;

  return (
    <section className="rounded-2xl border border-border/80 bg-card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={isOpen}
        className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-muted/30 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Icon className="w-4 h-4 text-muted-foreground shrink-0" />
          <span className="text-sm font-semibold text-foreground truncate">{title}</span>
          <span className="text-xs text-muted-foreground tabular-nums">· {count} active</span>
        </div>
        {isOpen ? (
          <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        )}
      </button>

      {isOpen && (
        <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-border/60">
          {children}
        </div>
      )}
    </section>
  );
}

export function TrackersTab({ onLogOffsetExpense, initialCategory = 'all' }: TrackersTabProps) {
  const selectedMonth = useFinanceStore((s) => s.selectedMonth);
  const recurringBills = useFinanceStore((s) => s.recurringBills);
  const emiTrackers = useFinanceStore((s) => s.emiTrackers);
  const sipPlans = useFinanceStore((s) => s.sipPlans);
  const commitments = useFinanceStore((s) => s.commitments);
  const debtRecords = useFinanceStore((s) => s.debtRecords);
  const goals = useGoalStore((s) => s.goals);

  const getUpcomingFinancialObligations = useFinanceStore((s) => s.getUpcomingFinancialObligations);
  const payRecurringBill = useFinanceStore((s) => s.payRecurringBill);
  const payMonthlyEmi = useFinanceStore((s) => s.payMonthlyEmi);
  const payMonthlySip = useFinanceStore((s) => s.payMonthlySip);
  const settleCommitmentBalance = useFinanceStore((s) => s.settleCommitmentBalance);

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [categoryFilter, setCategoryFilter] = useState<TrackerCategory>(initialCategory);
  const feedback = useFeedback();

  React.useEffect(() => {
    if (initialCategory) {
      setCategoryFilter(initialCategory);
      setViewMode('list');
    }
  }, [initialCategory]);

  const upcoming30d = useMemo(
    () => getUpcomingFinancialObligations(31),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [getUpcomingFinancialObligations, selectedMonth, recurringBills, emiTrackers, sipPlans, commitments, debtRecords]
  );
  const totalUpcoming = useMemo(() => upcoming30d.reduce((s, item) => s + item.amount, 0), [upcoming30d]);

  const counts = useMemo(() => {
    const bills = recurringBills.filter((b) => !b.deletedAt && b.isActive).length;
    const emis = emiTrackers.filter((e) => !e.deletedAt && e.status === 'active').length;
    const sips = sipPlans.filter((s) => !s.deletedAt && s.isActive).length;
    const comms = commitments.filter((c) => !c.deletedAt && c.isActive).length;
    const friends = debtRecords.filter((d) => !d.deletedAt && d.status !== 'settled').length;
    const savings = goals.filter((g) => isFinanceSavingsGoal(g) && g.status !== 'completed').length;
    return {
      all: bills + emis + sips + comms + friends + savings,
      bills,
      emis,
      sips,
      commitments: comms,
      friends,
      savings,
    };
  }, [recurringBills, emiTrackers, sipPlans, commitments, debtRecords, goals]);

  const filterChips: Array<{ id: TrackerCategory; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'bills', label: 'Bills & Subs', count: counts.bills },
    { id: 'emis', label: 'EMIs', count: counts.emis },
    { id: 'sips', label: 'SIPs', count: counts.sips },
    { id: 'savings', label: 'Savings', count: counts.savings },
    { id: 'commitments', label: 'Commitments', count: counts.commitments },
    { id: 'friends', label: 'Friends', count: counts.friends },
  ];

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
      if (await settleCommitmentBalance(item.sourceId, undefined, selectedMonth)) {
        toast.success(`Settled ${item.title}`);
      }
      return;
    }
    setViewMode('list');
    setCategoryFilter(item.type === 'debt' ? 'friends' : 'all');
  };

  return (
    <div className="space-y-5 tour-finance-trackers">
      <div className="rounded-2xl border border-border/80 bg-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-xs sm:text-sm">
          <div>
            <span className="text-muted-foreground">Due next 30d: </span>
            <span className="font-semibold text-foreground tabular-nums">{upcoming30d.length}</span>
          </div>
          <span aria-hidden="true" className="text-border">|</span>
          <div>
            <span className="text-muted-foreground">Total remaining: </span>
            <FinanceAmount value={totalUpcoming} className="font-semibold text-foreground" />
          </div>
        </div>

        <div
          role="group"
          aria-label="Bills view mode"
          className="inline-flex items-center rounded-xl bg-muted/75 p-0.5 text-xs"
        >
          <button
            type="button"
            aria-pressed={viewMode === 'list'}
            onClick={() => {
              feedback.tap();
              setViewMode('list');
            }}
            className={`h-8 px-3 rounded-lg font-medium inline-flex items-center gap-1.5 transition-colors ${
              viewMode === 'list' ? 'bg-background text-foreground shadow-xs font-semibold' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>List</span>
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'calendar'}
            onClick={() => {
              feedback.tap();
              setViewMode('calendar');
            }}
            className={`h-8 px-3 rounded-lg font-medium inline-flex items-center gap-1.5 transition-colors ${
              viewMode === 'calendar' ? 'bg-background text-foreground shadow-xs font-semibold' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Calendar</span>
          </button>
        </div>
      </div>

      {viewMode === 'calendar' ? (
        <BillCalendarView />
      ) : (
        <div className="space-y-5">
          <DueSoonSection items={upcoming30d} onPay={handleQuickPayObligation} />

          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
            {filterChips.map((chip) => {
              const active = categoryFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => {
                    feedback.tap();
                    setCategoryFilter(chip.id);
                  }}
                  className={`h-8 px-3 rounded-full text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                    active
                      ? 'bg-foreground text-background border-foreground'
                      : 'bg-card text-muted-foreground border-border/80 hover:text-foreground'
                  }`}
                >
                  {chip.label}
                  <span className="ml-1.5 opacity-75 tabular-nums">{chip.count}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-4">
            {(categoryFilter === 'all' || categoryFilter === 'bills') && (
              <CollapsibleTrackerSection
                title="Bills & Subscriptions"
                count={counts.bills}
                icon={Repeat}
                defaultOpen={counts.bills > 0}
                forceOpen={categoryFilter === 'bills'}
              >
                <BillsSubsSection />
                <div className="pt-4 border-t border-border/60">
                  <SmartRulesSection />
                </div>
              </CollapsibleTrackerSection>
            )}

            {(categoryFilter === 'all' || categoryFilter === 'emis') && (
              <CollapsibleTrackerSection
                title="EMIs & Loan Payoff"
                count={counts.emis}
                icon={Landmark}
                defaultOpen={counts.emis > 0}
                forceOpen={categoryFilter === 'emis'}
              >
                <EmisPayoffSection />
              </CollapsibleTrackerSection>
            )}

            {(categoryFilter === 'all' || categoryFilter === 'sips') && (
              <CollapsibleTrackerSection
                title="SIPs & Investments"
                count={counts.sips}
                icon={TrendingUp}
                defaultOpen={counts.sips > 0}
                forceOpen={categoryFilter === 'sips'}
              >
                <SipsSection />
              </CollapsibleTrackerSection>
            )}

            {(categoryFilter === 'all' || categoryFilter === 'savings') && (
              <CollapsibleTrackerSection
                title="Savings Goals"
                count={counts.savings}
                icon={PiggyBank}
                defaultOpen={counts.savings > 0}
                forceOpen={categoryFilter === 'savings'}
              >
                <SavingsGoalsSection />
              </CollapsibleTrackerSection>
            )}

            {(categoryFilter === 'all' || categoryFilter === 'commitments') && (
              <CollapsibleTrackerSection
                title="Monthly Commitments"
                count={counts.commitments}
                icon={HeartHandshake}
                defaultOpen={counts.commitments > 0}
                forceOpen={categoryFilter === 'commitments'}
              >
                <CommitmentsSection onLogOffsetExpense={onLogOffsetExpense} />
              </CollapsibleTrackerSection>
            )}

            {(categoryFilter === 'all' || categoryFilter === 'friends') && (
              <CollapsibleTrackerSection
                title="Friends & Splits"
                count={counts.friends}
                icon={Users}
                defaultOpen={counts.friends > 0}
                forceOpen={categoryFilter === 'friends'}
              >
                <FriendsDebtSection />
              </CollapsibleTrackerSection>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
