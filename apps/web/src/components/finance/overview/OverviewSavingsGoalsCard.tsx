'use client';

import React, { useMemo, useState } from 'react';
import { ArrowRight, PiggyBank, Plus } from 'lucide-react';
import { computeSavingsGoalProgress } from '@habitflow/core';
import { useFinanceStore } from '@/lib/stores/finance-store';
import { useGoalStore } from '@/lib/stores/goal-store';
import type { Goal } from '@/lib/types';
import { cn } from '@/lib/utils';
import { FinanceCard } from '../shared/FinanceCard';
import { FinanceAmount } from '../shared/FinancePrivacyContext';
import { isFinanceSavingsGoal } from '../trackers/SavingsGoalsSection';
import { SavingsDepositModal } from '../trackers/SavingsDepositModal';
import { SavingsGoalModal } from '../trackers/SavingsGoalModal';

interface OverviewSavingsGoalsCardProps {
  onOpenSavingsTab: () => void;
}

export function OverviewSavingsGoalsCard({ onOpenSavingsTab }: OverviewSavingsGoalsCardProps) {
  const goals = useGoalStore((s) => s.goals);
  const accounts = useFinanceStore((s) => s.accounts);
  const sipPlans = useFinanceStore((s) => s.sipPlans);
  const transactions = useFinanceStore((s) => s.transactions);

  const [depositGoal, setDepositGoal] = useState<Goal | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const goalItems = useMemo(() => {
    const priorityRank = { high: 0, medium: 1, low: 2 };
    return goals
      .filter(isFinanceSavingsGoal)
      .map((goal) => ({
        goal,
        progress: computeSavingsGoalProgress(goal, { accounts, sipPlans, transactions }),
      }))
      .filter((item) => !item.progress.isCompleted)
      .sort((a, b) => {
        const pDiff = (priorityRank[a.goal.priority] ?? 1) - (priorityRank[b.goal.priority] ?? 1);
        if (pDiff !== 0) return pDiff;
        return (a.goal.deadline || '').localeCompare(b.goal.deadline || '');
      });
  }, [goals, accounts, sipPlans, transactions]);

  const totals = useMemo(() => {
    const saved = goalItems.reduce((sum, item) => sum + item.progress.currentAmount, 0);
    const target = goalItems.reduce((sum, item) => sum + item.progress.targetAmount, 0);
    return { saved, target };
  }, [goalItems]);

  const visible = goalItems.slice(0, 3);

  return (
    <>
      <FinanceCard
        title="Savings Goals"
        subtitle={
          goalItems.length > 0 ? (
            <span>
              {goalItems.length} active · <FinanceAmount value={totals.saved} className="font-medium text-foreground" /> saved of{' '}
              <FinanceAmount value={totals.target} />
            </span>
          ) : (
            'Target-based sinking funds'
          )
        }
        action={
          <button
            type="button"
            onClick={onOpenSavingsTab}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <span>View all</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        }
      >
        {visible.length === 0 ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-dashed border-border/80 px-4 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <PiggyBank className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">Create a savings target</p>
                <p className="text-xs text-muted-foreground truncate">
                  Track an emergency fund, travel fund, or big purchase.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 hover:opacity-90 transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Goal</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {visible.map(({ goal, progress }) => {
              const barColor = progress.isOverdue
                ? 'bg-rose-500'
                : progress.isOnTrack
                  ? 'bg-emerald-500'
                  : 'bg-amber-500';
              return (
                <div
                  key={goal.id}
                  className="rounded-xl border border-border/70 bg-background/60 p-3.5 space-y-2.5 flex flex-col justify-between"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">{goal.title}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        <FinanceAmount value={progress.currentAmount} className="font-medium text-foreground" />
                        {' / '}
                        <FinanceAmount value={progress.targetAmount} />
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDepositGoal(goal)}
                      className="h-7 px-2.5 rounded-lg border border-border/80 bg-background hover:bg-muted text-xs font-medium text-foreground transition-colors whitespace-nowrap shrink-0"
                    >
                      + Deposit
                    </button>
                  </div>

                  <div className="space-y-1">
                    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        style={{ width: `${progress.progressPct}%` }}
                        className={cn('h-full rounded-full transition-all duration-300', barColor)}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                      <span>{progress.progressPct}%</span>
                      <span>
                        {progress.isOverdue ? 'Overdue' : `${progress.daysRemaining}d left`}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </FinanceCard>

      <SavingsGoalModal open={isCreateOpen} onOpenChange={setIsCreateOpen} />
      <SavingsDepositModal
        open={Boolean(depositGoal)}
        onOpenChange={(open) => {
          if (!open) setDepositGoal(null);
        }}
        goal={depositGoal}
        initialMode="deposit"
      />
    </>
  );
}
