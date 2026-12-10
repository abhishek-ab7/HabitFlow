'use client';

import React, { useMemo } from 'react';
import { Split, Users, Repeat, Plus, X } from 'lucide-react';
import { formatINR } from '@/lib/stores/finance-store';
import type { DebtRecord, FinanceAccount, FinanceCategory } from '@/lib/types';
import { Input } from '@/components/ui/input';
import type { FriendSplitRow, SplitRow } from './tx-modal-types';
import { analyzeFriendSplitRows, getUniqueFriendNames } from './tx-split-helpers';

function CategorySplitEditor(params: {
  splitRows: SplitRow[];
  setSplitRows: React.Dispatch<React.SetStateAction<SplitRow[]>>;
  splitRemaining: number;
  activeCategories: FinanceCategory[];
}) {
  const { splitRows, setSplitRows, splitRemaining, activeCategories } = params;
  const isBalanced = Math.abs(splitRemaining) <= 0.01;
  const statusLabel = isBalanced
    ? 'Balanced ₹0'
    : splitRemaining > 0
    ? `Remaining ${formatINR(splitRemaining)}`
    : `Over by ${formatINR(Math.abs(splitRemaining))}`;

  return (
    <div className="rounded-xl border border-primary/30 bg-card p-3 space-y-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-foreground">Split across categories</span>
        <span className={`font-mono tabular-nums font-semibold ${isBalanced ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
          {statusLabel}
        </span>
      </div>

      <div className="space-y-2">
        {splitRows.map((row, idx) => (
          <div key={row.id} className="grid grid-cols-12 gap-1.5 items-center">
            <select
              aria-label={`Split category ${idx + 1}`}
              value={row.categoryId}
              onChange={(e) => setSplitRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, categoryId: e.target.value } : r)))}
              className="col-span-7 h-9 px-2 text-xs rounded-lg border border-input bg-background text-foreground"
            >
              {activeCategories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <Input
              type="number"
              min="0"
              step="any"
              value={row.amountStr}
              onChange={(e) => setSplitRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, amountStr: e.target.value } : r)))}
              placeholder="₹0"
              aria-label={`Split amount ${idx + 1}`}
              className="col-span-4 h-9 text-xs font-mono tabular-nums text-right rounded-lg"
            />
            <button
              type="button"
              disabled={splitRows.length <= 2}
              onClick={() => setSplitRows((prev) => prev.filter((r) => r.id !== row.id))}
              aria-label="Remove split row"
              className="col-span-1 h-9 flex items-center justify-center text-muted-foreground hover:text-rose-500 disabled:opacity-30"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() =>
          setSplitRows((prev) => [
            ...prev,
            { id: crypto.randomUUID(), categoryId: activeCategories[0]?.id || '', amountStr: splitRemaining > 0 ? String(splitRemaining) : '', note: '' },
          ])
        }
        className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
      >
        <Plus className="w-3.5 h-3.5" />
        Add category row
      </button>
    </div>
  );
}

function FriendSplitDrawer(params: {
  friendSplitRows: FriendSplitRow[];
  friendSplitIncludeMe: boolean;
  onAddFriendRow: (prefillName?: string) => void;
  onUpdateFriendName: (id: string, name: string) => void;
  onUpdateFriendAmount: (id: string, amountStr: string) => void;
  onRemoveFriendRow: (id: string) => void;
  onDistributeEqually: () => void;
  onToggleIncludeMe: () => void;
  activeDebts: DebtRecord[];
  numericAmount: number;
  categoryName: string;
  isCreditCard: boolean;
}) {
  const {
    friendSplitRows, friendSplitIncludeMe, onAddFriendRow, onUpdateFriendName,
    onUpdateFriendAmount, onRemoveFriendRow, onDistributeEqually, onToggleIncludeMe,
    activeDebts, numericAmount, categoryName, isCreditCard,
  } = params;

  const uniqueFriendNames = useMemo(() => getUniqueFriendNames(activeDebts), [activeDebts]);
  const selectedLowerSet = useMemo(
    () => new Set(friendSplitRows.map((r) => r.friendName.trim().toLowerCase()).filter(Boolean)),
    [friendSplitRows]
  );
  const availableFriendChips = useMemo(
    () => uniqueFriendNames.filter((name) => !selectedLowerSet.has(name.toLowerCase())),
    [uniqueFriendNames, selectedLowerSet]
  );
  const analysis = useMemo(
    () => analyzeFriendSplitRows(friendSplitRows, numericAmount),
    [friendSplitRows, numericAmount]
  );

  const hasNamedMissingAmount = friendSplitRows.some(
    (r) => Boolean(r.friendName.trim()) && (parseFloat(r.amountStr) || 0) <= 0
  );
  const hasUnnamedExtraAmount =
    friendSplitRows.length > 1 &&
    friendSplitRows.some((r) => !r.friendName.trim() && (parseFloat(r.amountStr) || 0) > 0);
  const showInlineError =
    analysis.isOverAllocated ||
    analysis.duplicateNamesLower.size > 0 ||
    hasNamedMissingAmount ||
    hasUnnamedExtraAmount;

  return (
    <div className="rounded-xl border border-sky-500/30 bg-card p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-semibold text-foreground">Split with friends</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleIncludeMe}
            aria-pressed={friendSplitIncludeMe}
            className={`px-2 py-1 rounded-md border text-[11px] font-medium transition-colors ${
              friendSplitIncludeMe
                ? 'border-sky-500/50 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                : 'border-border bg-background text-muted-foreground hover:text-foreground'
            }`}
          >
            {friendSplitIncludeMe ? 'Include me' : 'Exclude me (₹0)'}
          </button>
          <button
            type="button"
            onClick={onDistributeEqually}
            className="px-2 py-1 rounded-md border border-border bg-background text-[11px] font-semibold text-primary hover:bg-muted transition-colors"
          >
            Split equally
          </button>
        </div>
      </div>

      {availableFriendChips.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap">
          {availableFriendChips.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => onAddFriendRow(name)}
              className="px-2 py-0.5 rounded-full border border-border bg-muted/40 hover:bg-sky-500/10 hover:border-sky-500/40 text-[11px] font-medium text-foreground transition-colors"
            >
              + {name}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-2">
        {friendSplitRows.map((row, idx) => {
          const cleanLower = row.friendName.trim().toLowerCase();
          const isDuplicate = Boolean(cleanLower && analysis.duplicateNamesLower.has(cleanLower));
          return (
            <div key={row.id} className="grid grid-cols-12 gap-1.5 items-center">
              <div className="col-span-7">
                <Input
                  value={row.friendName}
                  onChange={(e) => onUpdateFriendName(row.id, e.target.value)}
                  placeholder={`Friend ${idx + 1} (e.g. Rahul)`}
                  aria-label={`Friend name ${idx + 1}`}
                  list="existing-friends-list"
                  className={`h-9 text-xs rounded-lg ${isDuplicate ? 'border-rose-500 focus-visible:ring-rose-500' : ''}`}
                />
              </div>
              <div className="col-span-4">
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={row.amountStr}
                  onChange={(e) => onUpdateFriendAmount(row.id, e.target.value)}
                  placeholder="Owes ₹"
                  aria-label={`Friend share ${idx + 1}`}
                  className="h-9 text-xs font-mono tabular-nums text-right rounded-lg"
                />
              </div>
              <button
                type="button"
                onClick={() => onRemoveFriendRow(row.id)}
                aria-label={`Remove friend ${idx + 1}`}
                className="col-span-1 h-9 flex items-center justify-center text-muted-foreground hover:text-rose-500"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      <datalist id="existing-friends-list">
        {uniqueFriendNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onAddFriendRow()}
          className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          Add friend
        </button>
        <span
          className={`text-[11px] font-mono tabular-nums font-semibold ${
            analysis.isOverAllocated ? 'text-rose-600 dark:text-rose-400' : 'text-muted-foreground'
          }`}
        >
          {analysis.isOverAllocated
            ? `Over by ${formatINR(analysis.overBy)}`
            : `${analysis.validEntries.length} friend${analysis.validEntries.length === 1 ? '' : 's'} · ${formatINR(analysis.totalFriendsShare)}`}
        </span>
      </div>

      {showInlineError ? (
        <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium" role="alert">
          {analysis.validationError}
        </p>
      ) : (
        <p className="text-[11px] text-muted-foreground font-mono tabular-nums">
          You pay <strong className="text-foreground">{formatINR(analysis.myShare)}</strong> ({categoryName}),{' '}
          {analysis.validEntries.length <= 1 ? 'Friend owes' : `${analysis.validEntries.length} friends owe`}{' '}
          <strong className="text-sky-600 dark:text-sky-400">{formatINR(analysis.totalFriendsShare)}</strong>
          {isCreditCard && <span> (Credit Card swipe: {formatINR(numericAmount)})</span>}
        </p>
      )}
    </div>
  );
}

function RecurringBillDrawer(params: {
  recurringCadence: 'monthly' | 'quarterly' | 'yearly';
  setRecurringCadence: React.Dispatch<React.SetStateAction<'monthly' | 'quarterly' | 'yearly'>>;
  recurringDueDay: string;
  setRecurringDueDay: React.Dispatch<React.SetStateAction<string>>;
}) {
  const { recurringCadence, setRecurringCadence, recurringDueDay, setRecurringDueDay } = params;
  return (
    <div className="rounded-xl border border-emerald-500/30 bg-card p-3 grid grid-cols-2 gap-2.5">
      <div className="space-y-1">
        <label htmlFor="tx-rec-cadence" className="text-[11px] font-medium text-muted-foreground block">Cadence</label>
        <select
          id="tx-rec-cadence"
          value={recurringCadence}
          onChange={(e) => setRecurringCadence(e.target.value as 'monthly' | 'quarterly' | 'yearly')}
          className="w-full h-9 px-2.5 text-xs rounded-lg border border-input bg-background text-foreground"
        >
          <option value="monthly">Monthly</option>
          <option value="quarterly">Quarterly</option>
          <option value="yearly">Yearly</option>
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor="tx-rec-day" className="text-[11px] font-medium text-muted-foreground block">Due Day (1–31)</label>
        <Input id="tx-rec-day" type="number" min="1" max="31" value={recurringDueDay} onChange={(e) => setRecurringDueDay(e.target.value)} className="h-9 text-xs font-mono tabular-nums rounded-lg" />
      </div>
    </div>
  );
}

export function TxSplitAndRecurringSection(params: {
  isCategorySplitEnabled: boolean;
  onToggleCategorySplit: () => void;
  isSplitEnabled: boolean;
  onToggleFriendSplit: () => void;
  isRecurringEnabled: boolean;
  setIsRecurringEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  splitRows: SplitRow[];
  setSplitRows: React.Dispatch<React.SetStateAction<SplitRow[]>>;
  splitRemaining: number;
  activeCategories: FinanceCategory[];
  friendSplitRows: FriendSplitRow[];
  friendSplitIncludeMe: boolean;
  onAddFriendRow: (prefillName?: string) => void;
  onUpdateFriendName: (id: string, name: string) => void;
  onUpdateFriendAmount: (id: string, amountStr: string) => void;
  onRemoveFriendRow: (id: string) => void;
  onDistributeEqually: () => void;
  onToggleIncludeMe: () => void;
  activeDebts: DebtRecord[];
  numericAmount: number;
  categoryName: string;
  selectedAccount?: FinanceAccount;
  recurringCadence: 'monthly' | 'quarterly' | 'yearly';
  setRecurringCadence: React.Dispatch<React.SetStateAction<'monthly' | 'quarterly' | 'yearly'>>;
  recurringDueDay: string;
  setRecurringDueDay: React.Dispatch<React.SetStateAction<string>>;
}) {
  const {
    isCategorySplitEnabled, onToggleCategorySplit, isSplitEnabled, onToggleFriendSplit,
    isRecurringEnabled, setIsRecurringEnabled, splitRows, setSplitRows, splitRemaining,
    activeCategories, friendSplitRows, friendSplitIncludeMe, onAddFriendRow,
    onUpdateFriendName, onUpdateFriendAmount, onRemoveFriendRow, onDistributeEqually,
    onToggleIncludeMe, activeDebts, numericAmount, categoryName, selectedAccount,
    recurringCadence, setRecurringCadence, recurringDueDay, setRecurringDueDay,
  } = params;

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={onToggleCategorySplit}
          className={`min-h-[38px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            isCategorySplitEnabled ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card text-muted-foreground hover:text-foreground'
          }`}
        >
          <Split className="w-3.5 h-3.5" />
          <span>Split Cats</span>
        </button>

        <button
          type="button"
          onClick={onToggleFriendSplit}
          className={`min-h-[38px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            isSplitEnabled ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400' : 'border-border bg-card text-muted-foreground hover:text-foreground'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Friend Split</span>
        </button>

        <button
          type="button"
          onClick={() => setIsRecurringEnabled((v) => !v)}
          className={`min-h-[38px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            isRecurringEnabled ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'border-border bg-card text-muted-foreground hover:text-foreground'
          }`}
        >
          <Repeat className="w-3.5 h-3.5" />
          <span>Recurring</span>
        </button>
      </div>

      {isCategorySplitEnabled && (
        <CategorySplitEditor splitRows={splitRows} setSplitRows={setSplitRows} splitRemaining={splitRemaining} activeCategories={activeCategories} />
      )}
      {isSplitEnabled && (
        <FriendSplitDrawer
          friendSplitRows={friendSplitRows}
          friendSplitIncludeMe={friendSplitIncludeMe}
          onAddFriendRow={onAddFriendRow}
          onUpdateFriendName={onUpdateFriendName}
          onUpdateFriendAmount={onUpdateFriendAmount}
          onRemoveFriendRow={onRemoveFriendRow}
          onDistributeEqually={onDistributeEqually}
          onToggleIncludeMe={onToggleIncludeMe}
          activeDebts={activeDebts}
          numericAmount={numericAmount}
          categoryName={categoryName}
          isCreditCard={selectedAccount?.type === 'credit_card'}
        />
      )}
      {isRecurringEnabled && (
        <RecurringBillDrawer
          recurringCadence={recurringCadence}
          setRecurringCadence={setRecurringCadence}
          recurringDueDay={recurringDueDay}
          setRecurringDueDay={setRecurringDueDay}
        />
      )}
    </div>
  );
}
