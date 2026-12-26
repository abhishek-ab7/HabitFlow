'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { PiggyBank } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Textarea } from '@/components/ui/textarea';
import { useFeedback } from '@/hooks/use-feedback';
import { getLocalIsoDate, addDays } from '@/lib/finance/credit-card-cycles';
import { useFinanceStore } from '@/lib/stores/finance-store';
import { useGoalStore } from '@/lib/stores/goal-store';
import type { Goal, Priority } from '@/lib/types';
import { cn } from '@/lib/utils';
import { FinanceAmount } from '../shared/FinancePrivacyContext';

interface SavingsGoalModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingGoal?: Goal | null;
  onSaved?: (goal?: Goal) => void;
}

function toggleId(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
}

export function SavingsGoalModal({
  open,
  onOpenChange,
  editingGoal,
  onSaved,
}: SavingsGoalModalProps) {
  const accounts = useFinanceStore((s) => s.accounts);
  const sipPlans = useFinanceStore((s) => s.sipPlans);
  const addGoal = useGoalStore((s) => s.addGoal);
  const editGoal = useGoalStore((s) => s.editGoal);
  const feedback = useFeedback();

  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [startingAmount, setStartingAmount] = useState('');
  const [deadline, setDeadline] = useState(() => addDays(getLocalIsoDate(), 180));
  const [priority, setPriority] = useState<Priority>('medium');
  const [isFocus, setIsFocus] = useState(false);
  const [description, setDescription] = useState('');
  const [linkedAccountIds, setLinkedAccountIds] = useState<string[]>([]);
  const [linkedSipIds, setLinkedSipIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const linkableAccounts = useMemo(
    () => accounts.filter((a) => !a.deletedAt && !a.archived && a.type !== 'credit_card'),
    [accounts]
  );

  const linkableSips = useMemo(
    () => sipPlans.filter((s) => !s.deletedAt && s.isActive),
    [sipPlans]
  );

  useEffect(() => {
    if (!open) return;
    if (editingGoal) {
      setTitle(editingGoal.title || '');
      setTargetAmount(
        editingGoal.financialLink?.targetAmount ? String(editingGoal.financialLink.targetAmount) : ''
      );
      setStartingAmount(
        editingGoal.financialLink?.startingAmount ? String(editingGoal.financialLink.startingAmount) : ''
      );
      setDeadline(editingGoal.deadline ? editingGoal.deadline.slice(0, 10) : addDays(getLocalIsoDate(), 180));
      setPriority(editingGoal.priority || 'medium');
      setIsFocus(Boolean(editingGoal.isFocus));
      setDescription(editingGoal.description || '');
      setLinkedAccountIds(editingGoal.financialLink?.linkedAccountIds ?? []);
      setLinkedSipIds(editingGoal.financialLink?.linkedSipIds ?? []);
    } else {
      setTitle('');
      setTargetAmount('');
      setStartingAmount('');
      setDeadline(addDays(getLocalIsoDate(), 180));
      setPriority('medium');
      setIsFocus(false);
      setDescription('');
      setLinkedAccountIds([]);
      setLinkedSipIds([]);
    }
  }, [open, editingGoal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTarget = parseFloat(targetAmount);
    const parsedStarting = Math.max(0, parseFloat(startingAmount) || 0);

    if (!title.trim()) {
      feedback.error();
      toast.error('Enter a savings goal title');
      return;
    }
    if (!Number.isFinite(parsedTarget) || parsedTarget <= 0) {
      feedback.error();
      toast.error('Enter a valid target amount greater than 0');
      return;
    }
    if (!deadline) {
      feedback.error();
      toast.error('Select a target date');
      return;
    }

    setIsSaving(true);
    try {
      const financialLink = {
        type: 'savings_target' as const,
        targetAmount: parsedTarget,
        startingAmount: parsedStarting,
        linkedAccountIds: linkedAccountIds.length > 0 ? linkedAccountIds : undefined,
        linkedSipIds: linkedSipIds.length > 0 ? linkedSipIds : undefined,
      };

      if (editingGoal) {
        await editGoal(editingGoal.id, {
          title: title.trim(),
          description: description.trim() || undefined,
          priority,
          deadline,
          isFocus,
          financialLink,
        });
        feedback.success();
        toast.success(`Updated savings goal: ${title.trim()}`);
        onSaved?.(editingGoal);
      } else {
        const created = await addGoal({
          title: title.trim(),
          description: description.trim() || undefined,
          areaOfLife: 'finance',
          priority,
          startDate: getLocalIsoDate(),
          deadline,
          milestones: [],
          isFocus,
          financialLink,
        });
        feedback.success();
        toast.success(`Created savings goal: ${created.title}`);
        onSaved?.(created);
      }
      onOpenChange(false);
    } catch (err) {
      feedback.error();
      toast.error(err instanceof Error ? err.message : 'Failed to save goal');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <PiggyBank className="w-4 h-4" />
            </span>
            <span>{editingGoal ? 'Edit Savings Goal' : 'New Savings Goal'}</span>
          </DialogTitle>
          <DialogDescription>
            Set a financial target, link accounts or SIPs, and log deposits directly from Finance.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-1">
          <div className="space-y-1.5">
            <Label htmlFor="sg-title">Goal Name</Label>
            <Input
              id="sg-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Emergency Fund, Japan Trip, MacBook Pro"
              className="h-11"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="sg-target">Target Amount (₹)</Label>
              <Input
                id="sg-target"
                type="number"
                min="1"
                step="any"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="100000"
                className="h-11 font-mono tabular-nums"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sg-starting">Starting Saved (₹)</Label>
              <Input
                id="sg-starting"
                type="number"
                min="0"
                step="any"
                value={startingAmount}
                onChange={(e) => setStartingAmount(e.target.value)}
                placeholder="0"
                className="h-11 font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="sg-deadline">Target Date</Label>
              <Input
                id="sg-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="h-11"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sg-priority">Priority</Label>
              <select
                id="sg-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="w-full h-11 px-3 text-sm rounded-xl border border-input bg-background"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          {linkableAccounts.length > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Link Bank / Wallet Accounts (optional)
              </Label>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {linkableAccounts.map((acc) => {
                  const selected = linkedAccountIds.includes(acc.id);
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => setLinkedAccountIds((prev) => toggleId(prev, acc.id))}
                      className={cn(
                        'px-2.5 py-1.5 rounded-lg text-xs border font-medium transition-colors inline-flex items-center gap-1.5',
                        selected
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-background border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted/40'
                      )}
                    >
                      <span>{acc.name}</span>
                      <FinanceAmount
                        value={acc.balance}
                        className={cn('text-[11px]', selected ? 'text-white/90' : 'opacity-80')}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {linkableSips.length > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Link SIP Portfolios (optional)
              </Label>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {linkableSips.map((sip) => {
                  const selected = linkedSipIds.includes(sip.id);
                  const val = Math.max(sip.currentValue || 0, sip.totalInvested || 0);
                  return (
                    <button
                      key={sip.id}
                      type="button"
                      onClick={() => setLinkedSipIds((prev) => toggleId(prev, sip.id))}
                      className={cn(
                        'px-2.5 py-1.5 rounded-lg text-xs border font-medium transition-colors inline-flex items-center gap-1.5',
                        selected
                          ? 'bg-violet-600 text-white border-violet-600'
                          : 'bg-background border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted/40'
                      )}
                    >
                      <span>{sip.name}</span>
                      <FinanceAmount
                        value={val}
                        className={cn('text-[11px]', selected ? 'text-white/90' : 'opacity-80')}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="sg-desc">Notes (optional)</Label>
            <Textarea
              id="sg-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Monthly target plan or milestone notes..."
              rows={2}
            />
          </div>

          <div className="flex items-center gap-2 pt-0.5">
            <Checkbox
              id="sg-focus"
              checked={isFocus}
              onCheckedChange={(checked) => setIsFocus(Boolean(checked))}
            />
            <Label htmlFor="sg-focus" className="text-xs font-medium cursor-pointer">
              Pin as Focus Goal on Dashboard
            </Label>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Saving...' : editingGoal ? 'Update Goal' : 'Create Savings Goal'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
