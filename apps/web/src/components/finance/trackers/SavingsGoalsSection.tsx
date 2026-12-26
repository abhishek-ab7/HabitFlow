'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { computeSavingsGoalProgress, type SavingsGoalProgress } from '@habitflow/core';
import { Button } from '@/components/ui/button';
import { useFeedback } from '@/hooks/use-feedback';
import { formatHumanDate } from '@/lib/date-format';
import { useFinanceStore } from '@/lib/stores/finance-store';
import { useGoalStore } from '@/lib/stores/goal-store';
import type { Goal } from '@/lib/types';
import { cn } from '@/lib/utils';
import { FinanceAmount } from '../shared/FinancePrivacyContext';
import { SavingsDepositModal } from './SavingsDepositModal';
import { SavingsGoalModal } from './SavingsGoalModal';

type GoalWithOptionalDeleted = Goal & { deletedAt?: string | null };

export function isFinanceSavingsGoal(goal: Goal): boolean {
  const g = goal as GoalWithOptionalDeleted;
  return (
    !g.archived &&
    !g.deletedAt &&
    g.areaOfLife === 'finance' &&
    g.financialLink?.type === 'savings_target'
  );
}

function getGoalStatusBadge(progress: SavingsGoalProgress): { label: string; cls: string } {
  if (progress.isCompleted) {
    return {
      label: 'Completed',
      cls: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    };
  }
  if (progress.isOverdue) {
    return {
      label: 'Overdue',
      cls: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
    };
  }
  if (progress.isOnTrack) {
    return {
      label: 'On Track',
      cls: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    };
  }
  return {
    label: 'Behind Pace',
    cls: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  };
}

function SavingsSummaryStrip({
  activeCount,
  totalSaved,
  totalTarget,
}: {
  activeCount: number;
  totalSaved: number;
  totalTarget: number;
}) {
  const overallPct = totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 100)) : 0;

  return (
    <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-4 gap-4">
      <div>
        <span className="text-xs text-muted-foreground block">Active Goals</span>
        <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-foreground">
          {activeCount}
        </span>
      </div>
      <div>
        <span className="text-xs text-muted-foreground block">Total Saved</span>
        <FinanceAmount
          value={totalSaved}
          className="text-base sm:text-lg font-bold text-emerald-600 dark:text-emerald-400"
        />
      </div>
      <div>
        <span className="text-xs text-muted-foreground block">Total Target</span>
        <FinanceAmount
          value={totalTarget}
          className="text-base sm:text-lg font-bold text-foreground"
        />
      </div>
      <div>
        <span className="text-xs text-muted-foreground block">Overall Progress</span>
        <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-foreground">
          {overallPct}%
        </span>
      </div>
    </div>
  );
}

function SavingsGoalCard(props: {
  goal: Goal;
  progress: SavingsGoalProgress;
  onDeposit: (goal: Goal) => void;
  onWithdraw: (goal: Goal) => void;
  onEdit: (goal: Goal) => void;
  onToggleComplete: (goal: Goal, progress: SavingsGoalProgress) => Promise<void>;
  onDelete: (goal: Goal) => Promise<void>;
}) {
  const { goal, progress, onDeposit, onWithdraw, onEdit, onToggleComplete, onDelete } = props;
  const [showDeposits, setShowDeposits] = useState(false);
  const badge = getGoalStatusBadge(progress);
  const barColor = progress.isCompleted
    ? 'bg-emerald-500'
    : progress.isOverdue
      ? 'bg-rose-500'
      : progress.isOnTrack
        ? 'bg-emerald-500'
        : 'bg-amber-500';

  return (
    <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <PiggyBank className="w-5 h-5" />
          </span>
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <p className="text-sm font-bold text-foreground truncate">{goal.title}</p>
              <span
                className={cn(
                  'text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0',
                  badge.cls
                )}
              >
                {badge.label}
              </span>
            </div>
            <p className="text-xs text-muted-foreground truncate">
              Target {formatHumanDate(goal.deadline, { includeYear: true })}
              {!progress.isCompleted && (
                <> · {progress.isOverdue ? 'Past due' : `${progress.daysRemaining}d left`}</>
              )}
            </p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <p className="text-sm font-bold text-foreground tabular-nums">
            <FinanceAmount value={progress.currentAmount} />
          </p>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            of <FinanceAmount value={progress.targetAmount} />
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
          <div
            style={{ width: `${progress.progressPct}%` }}
            className={cn('h-full rounded-full transition-all duration-300', barColor)}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
          <span>{progress.progressPct}% funded</span>
          {progress.isCompleted ? (
            <span className="text-emerald-600 dark:text-emerald-400 font-medium">Target achieved</span>
          ) : (
            <span>
              <FinanceAmount value={progress.remainingAmount} /> left
              {progress.requiredMonthlyPace > 0 && (
                <>
                  {' '}
                  · <FinanceAmount value={progress.requiredMonthlyPace} suffix="/mo" />
                </>
              )}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            onClick={() => onDeposit(goal)}
            className="min-h-[34px] px-3 text-xs rounded-lg"
          >
            + Deposit
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onWithdraw(goal)}
            className="min-h-[34px] px-2.5 text-xs rounded-lg"
          >
            - Withdraw
          </Button>
        </div>

        <div className="flex items-center gap-1">
          {progress.deposits.length > 0 && (
            <button
              type="button"
              onClick={() => setShowDeposits((v) => !v)}
              aria-expanded={showDeposits}
              className="min-h-[34px] px-2 rounded-lg text-xs text-muted-foreground hover:text-foreground hover:bg-muted inline-flex items-center gap-1 transition-colors"
            >
              <span>{progress.deposits.length} tx</span>
              {showDeposits ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => void onToggleComplete(goal, progress)}
            title={goal.status === 'completed' ? 'Reopen goal' : 'Mark goal completed'}
            aria-label={goal.status === 'completed' ? `Reopen ${goal.title}` : `Complete ${goal.title}`}
            className={cn(
              'min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-muted transition-colors',
              goal.status === 'completed'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-muted-foreground hover:text-emerald-600'
            )}
          >
            <CheckCircle2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onEdit(goal)}
            title={`Edit ${goal.title}`}
            aria-label={`Edit ${goal.title}`}
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void onDelete(goal)}
            title={`Delete ${goal.title}`}
            aria-label={`Delete ${goal.title}`}
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-rose-500 hover:bg-muted transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {showDeposits && progress.deposits.length > 0 && (
        <div className="pt-2 border-t border-border/60 space-y-1.5">
          {progress.deposits.slice(0, 5).map((entry) => (
            <div
              key={entry.transaction.id}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <p className="text-foreground truncate">
                  {entry.transaction.notes || entry.transaction.title}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {formatHumanDate(entry.transaction.date)}
                  {!entry.countsInNetContributions && ' · reflected in linked account'}
                </p>
              </div>
              <FinanceAmount
                value={entry.transaction.amount}
                prefix={entry.direction === 'withdrawal' ? '-' : '+'}
                className={cn(
                  'font-semibold shrink-0',
                  entry.direction === 'withdrawal'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                )}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SavingsGoalsSection() {
  const goals = useGoalStore((s) => s.goals);
  const editGoal = useGoalStore((s) => s.editGoal);
  const removeGoal = useGoalStore((s) => s.removeGoal);
  const accounts = useFinanceStore((s) => s.accounts);
  const sipPlans = useFinanceStore((s) => s.sipPlans);
  const transactions = useFinanceStore((s) => s.transactions);
  const feedback = useFeedback();

  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [depositGoal, setDepositGoal] = useState<Goal | null>(null);
  const [depositMode, setDepositMode] = useState<'deposit' | 'withdrawal'>('deposit');

  const savingsGoals = useMemo(() => {
    return goals
      .filter(isFinanceSavingsGoal)
      .map((goal) => ({
        goal,
        progress: computeSavingsGoalProgress(goal, {
          accounts,
          sipPlans,
          transactions,
        }),
      }))
      .sort((a, b) => {
        if (a.progress.isCompleted !== b.progress.isCompleted) {
          return a.progress.isCompleted ? 1 : -1;
        }
        return (a.goal.deadline || '').localeCompare(b.goal.deadline || '');
      });
  }, [goals, accounts, sipPlans, transactions]);

  const totals = useMemo(() => {
    const activeItems = savingsGoals.filter((item) => !item.progress.isCompleted);
    const totalSaved = savingsGoals.reduce((sum, item) => sum + item.progress.currentAmount, 0);
    const totalTarget = savingsGoals.reduce((sum, item) => sum + item.progress.targetAmount, 0);
    return {
      activeCount: activeItems.length,
      totalSaved,
      totalTarget,
    };
  }, [savingsGoals]);

  const handleToggleComplete = async (goal: Goal, progress: SavingsGoalProgress) => {
    const nextCompleted = goal.status !== 'completed';
    feedback.tap();
    await editGoal(goal.id, {
      status: nextCompleted ? 'completed' : progress.currentAmount > 0 ? 'in_progress' : 'not_started',
      completedAt: nextCompleted ? new Date().toISOString() : undefined,
    });
    toast.success(nextCompleted ? `Marked ${goal.title} completed` : `Reopened ${goal.title}`);
  };

  const handleDelete = async (goal: Goal) => {
    feedback.warning();
    await removeGoal(goal.id);
    toast.success(`Removed savings goal: ${goal.title}`);
  };

  return (
    <section className="space-y-4">
      <SavingsSummaryStrip
        activeCount={totals.activeCount}
        totalSaved={totals.totalSaved}
        totalTarget={totals.totalTarget}
      />

      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-foreground">Savings Goals</h2>
          <p className="text-xs text-muted-foreground">
            Track emergency funds, travel, and big-ticket purchases with linked deposits
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setEditingGoal(null);
            setIsGoalModalOpen(true);
          }}
          className="min-h-[40px] px-3.5 gap-1.5 text-xs rounded-xl whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New Goal
        </Button>
      </div>

      {savingsGoals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-6 text-center space-y-2.5">
          <p className="text-xs text-muted-foreground">
            No savings goals yet. Create a target for an emergency fund, vacation, or purchase and track every deposit.
          </p>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              setEditingGoal(null);
              setIsGoalModalOpen(true);
            }}
            className="min-h-[40px] px-4 text-xs rounded-xl"
          >
            Create First Savings Goal
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {savingsGoals.map(({ goal, progress }) => (
            <SavingsGoalCard
              key={goal.id}
              goal={goal}
              progress={progress}
              onDeposit={(g) => {
                setDepositGoal(g);
                setDepositMode('deposit');
              }}
              onWithdraw={(g) => {
                setDepositGoal(g);
                setDepositMode('withdrawal');
              }}
              onEdit={(g) => {
                setEditingGoal(g);
                setIsGoalModalOpen(true);
              }}
              onToggleComplete={handleToggleComplete}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      <SavingsGoalModal
        open={isGoalModalOpen}
        onOpenChange={(open) => {
          setIsGoalModalOpen(open);
          if (!open) setEditingGoal(null);
        }}
        editingGoal={editingGoal}
      />

      <SavingsDepositModal
        open={Boolean(depositGoal)}
        onOpenChange={(open) => {
          if (!open) setDepositGoal(null);
        }}
        goal={depositGoal}
        initialMode={depositMode}
      />
    </section>
  );
}
