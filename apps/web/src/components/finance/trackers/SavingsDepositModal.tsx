'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { toast } from 'sonner';
import { computeSavingsGoalProgress } from '@habitflow/core';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useFeedback } from '@/hooks/use-feedback';
import { getLocalIsoDate } from '@/lib/finance/credit-card-cycles';
import { useFinanceStore, formatINR } from '@/lib/stores/finance-store';
import { useGoalStore } from '@/lib/stores/goal-store';
import type { Goal } from '@/lib/types';
import { cn } from '@/lib/utils';
import { FinanceAmount } from '../shared/FinancePrivacyContext';

interface SavingsDepositModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: Goal | null;
  initialMode?: 'deposit' | 'withdrawal';
  onSaved?: () => void;
}

const QUICK_AMOUNTS = [1000, 2500, 5000, 10000] as const;

export function SavingsDepositModal({
  open,
  onOpenChange,
  goal,
  initialMode = 'deposit',
  onSaved,
}: SavingsDepositModalProps) {
  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const sipPlans = useFinanceStore((s) => s.sipPlans);
  const transactions = useFinanceStore((s) => s.transactions);
  const addTransaction = useFinanceStore((s) => s.addTransaction);
  const editGoal = useGoalStore((s) => s.editGoal);
  const feedback = useFeedback();

  const [mode, setMode] = useState<'deposit' | 'withdrawal'>(initialMode);
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [date, setDate] = useState(() => getLocalIsoDate());
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.deletedAt && !a.archived && a.type !== 'credit_card'),
    [accounts]
  );

  const fallbackAccounts = useMemo(
    () => (activeAccounts.length > 0 ? activeAccounts : accounts.filter((a) => !a.deletedAt && !a.archived)),
    [activeAccounts, accounts]
  );

  const progress = useMemo(() => {
    if (!goal) return null;
    return computeSavingsGoalProgress(goal, {
      accounts,
      sipPlans,
      transactions,
    });
  }, [goal, accounts, sipPlans, transactions]);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setAmount('');
    setDate(getLocalIsoDate());
    setNotes('');
    setAccountId('');
  }, [open, initialMode, goal?.id]);

  useEffect(() => {
    if (!open || accountId) return;
    const defaultAcc = fallbackAccounts.find((a) => a.isDefault) || fallbackAccounts[0];
    if (defaultAcc?.id) setAccountId(defaultAcc.id);
  }, [open, accountId, fallbackAccounts]);

  if (!goal) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      feedback.error();
      toast.error('Enter a valid amount greater than 0');
      return;
    }

    const resolvedAccountId = accountId || fallbackAccounts[0]?.id;
    if (!resolvedAccountId) {
      feedback.error();
      toast.error('Create an account in Finance -> Accounts first');
      return;
    }

    const isDeposit = mode === 'deposit';
    const activeCats = categories.filter((c) => !c.deletedAt && !c.archived);
    const preferredCat =
      activeCats.find((c) => c.slug === 'investments-savings') ||
      activeCats.find((c) => (isDeposit ? c.type === 'both' || c.type === 'expense' : c.type === 'income' || c.type === 'both')) ||
      activeCats[0];

    setIsSaving(true);
    try {
      await addTransaction({
        title: isDeposit ? `Savings Deposit: ${goal.title}` : `Savings Withdrawal: ${goal.title}`,
        amount: parsedAmount,
        type: isDeposit ? 'investment' : 'income',
        categoryId: preferredCat?.id || '',
        accountId: resolvedAccountId,
        date: date || getLocalIsoDate(),
        notes: notes.trim() || undefined,
        tags: [isDeposit ? 'savings-deposit' : 'savings-withdrawal'],
        isRecurring: false,
        linkedGoalId: goal.id,
      });

      if (
        isDeposit &&
        progress &&
        progress.targetAmount > 0 &&
        progress.currentAmount + parsedAmount >= progress.targetAmount &&
        goal.status !== 'completed'
      ) {
        await editGoal(goal.id, {
          status: 'completed',
          completedAt: new Date().toISOString(),
        });
        toast.success(`Goal reached! ${goal.title} is now 100% funded.`);
      } else {
        toast.success(
          `${isDeposit ? 'Deposited' : 'Withdrew'} ${formatINR(parsedAmount)} ${isDeposit ? 'to' : 'from'} ${goal.title}`
        );
      }

      feedback.coin();
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      feedback.error();
      toast.error(err instanceof Error ? err.message : 'Failed to log transaction');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle>{goal.title}</DialogTitle>
          <DialogDescription>
            {progress ? (
              <span>
                Saved <FinanceAmount value={progress.currentAmount} className="font-semibold text-foreground" /> of{' '}
                <FinanceAmount value={progress.targetAmount} className="font-semibold text-foreground" /> ({progress.progressPct}%)
              </span>
            ) : (
              'Log a deposit or withdrawal linked to this savings goal.'
            )}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-1">
          <div
            role="group"
            aria-label="Savings entry type"
            className="grid grid-cols-2 gap-1.5 rounded-xl bg-muted/70 p-1"
          >
            <button
              type="button"
              aria-pressed={mode === 'deposit'}
              onClick={() => setMode('deposit')}
              className={cn(
                'h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors',
                mode === 'deposit'
                  ? 'bg-background text-emerald-600 dark:text-emerald-400 shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Deposit</span>
            </button>
            <button
              type="button"
              aria-pressed={mode === 'withdrawal'}
              onClick={() => setMode('withdrawal')}
              className={cn(
                'h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors',
                mode === 'withdrawal'
                  ? 'bg-background text-rose-600 dark:text-rose-400 shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>Withdraw</span>
            </button>
          </div>

          <div className="space-y-2">
            <Label htmlFor="sd-amount">Amount (₹)</Label>
            <Input
              id="sd-amount"
              type="number"
              min="1"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g., 5000"
              className="h-11 font-mono tabular-nums text-base"
              autoFocus
              required
            />
            <div className="flex flex-wrap gap-1.5">
              {QUICK_AMOUNTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmount(String(preset))}
                  className="px-2.5 py-1 rounded-lg border border-border/80 bg-muted/40 hover:bg-muted text-xs font-medium text-foreground tabular-nums transition-colors"
                >
                  +{formatINR(preset)}
                </button>
              ))}
              {mode === 'deposit' && progress && progress.remainingAmount > 0 && (
                <button
                  type="button"
                  onClick={() => setAmount(String(progress.remainingAmount))}
                  className="px-2.5 py-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/15 text-xs font-medium text-emerald-700 dark:text-emerald-300 transition-colors"
                >
                  Fill remaining
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="sd-account">Account</Label>
              <select
                id="sd-account"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full h-11 px-3 text-sm rounded-xl border border-input bg-background"
                required
              >
                {fallbackAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sd-date">Date</Label>
              <Input
                id="sd-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-11"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sd-notes">Note (optional)</Label>
            <Input
              id="sd-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={mode === 'deposit' ? 'Monthly goal contribution' : 'Reason for withdrawal'}
              className="h-11"
            />
          </div>

          <DialogFooter className="pt-1">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving
                ? 'Saving...'
                : mode === 'deposit'
                  ? 'Log Deposit'
                  : 'Log Withdrawal'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
