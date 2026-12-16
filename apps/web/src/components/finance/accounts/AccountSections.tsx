'use client';

import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Scale,
  SlidersHorizontal,
  Star,
  Tag,
} from 'lucide-react';
import type { FinanceAccount, FinanceCategory, NetWorthSummary } from '@/lib/types';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { CategoryIcon } from '../CategoryIcon';
import { CreditCardItem } from '../credit-cards/CreditCardItem';
import { FinanceAmount } from '../shared/FinancePrivacyContext';

export function AccountsSummaryHeader({
  netWorth,
  onAddAccount,
}: {
  netWorth: NetWorthSummary;
  onAddAccount: () => void;
}) {
  const totalBase = netWorth.totalAssets + netWorth.totalLiabilities || 1;
  const assetsSharePct = Math.round((netWorth.totalAssets / totalBase) * 100);

  return (
    <section className="rounded-2xl border border-border/80 bg-card p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <span className="text-xs font-medium text-muted-foreground block">True Net Worth</span>
          <FinanceAmount
            value={netWorth.netWorth}
            className={`text-2xl sm:text-3xl font-semibold tracking-tight ${
              netWorth.netWorth < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-foreground'
            }`}
          />
        </div>

        <Button
          type="button"
          size="sm"
          onClick={onAddAccount}
          className="h-9 px-3.5 rounded-xl gap-1.5 text-xs font-semibold whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Add Account</span>
        </Button>
      </div>

      <div className="space-y-1.5">
        <div className="h-1.5 w-full rounded-full bg-rose-500/20 overflow-hidden flex">
          <div style={{ width: `${assetsSharePct}%` }} className="h-full bg-emerald-500 transition-all duration-300" />
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">
            Assets <FinanceAmount value={netWorth.totalAssets} className="font-semibold text-emerald-600 dark:text-emerald-400" />
          </span>
          <span className="text-muted-foreground">
            Liabilities <FinanceAmount value={netWorth.totalLiabilities} className="font-semibold text-rose-600 dark:text-rose-400" />
          </span>
        </div>
      </div>
    </section>
  );
}

function AssetAccountRow({
  acc,
  onEdit,
  onReconcile,
  onSetDefault,
}: {
  acc: FinanceAccount;
  onEdit: (acc: FinanceAccount) => void;
  onReconcile: (acc: FinanceAccount) => void;
  onSetDefault: (acc: FinanceAccount) => void;
}) {
  return (
    <div className="min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-muted/30 transition-colors">
      <button type="button" onClick={() => onEdit(acc)} className="flex items-center gap-3 min-w-0 flex-1 text-left">
        <span
          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          style={{ backgroundColor: `${acc.color}16`, color: acc.color }}
        >
          <CategoryIcon name={acc.icon} className="w-4 h-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground truncate flex items-center gap-1.5">
            <span className="truncate">{acc.name}</span>
            {acc.isDefault && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-primary/10 text-primary text-[10px] font-semibold shrink-0">
                Default
              </span>
            )}
          </p>
          <p className="text-xs text-muted-foreground capitalize">{acc.type.replace('_', ' ')}</p>
        </div>
      </button>

      <div className="flex items-center gap-2 shrink-0">
        <FinanceAmount value={acc.balance} className="text-sm sm:text-base font-semibold text-foreground whitespace-nowrap" />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Actions for ${acc.name}`}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48 rounded-xl">
            {!acc.isDefault && (
              <DropdownMenuItem onClick={() => onSetDefault(acc)} className="gap-2 py-2">
                <Star className="w-4 h-4 text-primary" />
                <span>Set as Default</span>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => onReconcile(acc)} className="gap-2 py-2">
              <Scale className="w-4 h-4 text-primary" />
              <span>Reconcile Balance</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onEdit(acc)} className="gap-2 py-2">
              <Pencil className="w-4 h-4 text-muted-foreground" />
              <span>Edit Account</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

export function LiquidAccountsSection(params: {
  assetAccounts: FinanceAccount[];
  onEdit: (acc: FinanceAccount) => void;
  onReconcile: (acc: FinanceAccount) => void;
  onSetDefault: (acc: FinanceAccount) => void;
  onAddAccount: () => void;
}) {
  const { assetAccounts, onEdit, onReconcile, onSetDefault, onAddAccount } = params;
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">
          Liquid &amp; Investment Accounts ({assetAccounts.length})
        </h2>
        <button
          type="button"
          onClick={onAddAccount}
          className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          + Add
        </button>
      </div>
      {assetAccounts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/80 p-5 text-xs text-muted-foreground">
          No liquid or investment accounts yet. Add a bank, UPI, cash, or investment account to track balances.
        </div>
      ) : (
        <div className="rounded-2xl border border-border/80 bg-card divide-y divide-border/60 overflow-hidden">
          {assetAccounts.map((acc) => (
            <AssetAccountRow
              key={acc.id}
              acc={acc}
              onEdit={onEdit}
              onReconcile={onReconcile}
              onSetDefault={onSetDefault}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export function CreditCardsSection(params: {
  creditCards: FinanceAccount[];
  onEdit: (acc: FinanceAccount) => void;
  onSetDefault: (acc: FinanceAccount) => void;
  onAddCreditCard: () => void;
}) {
  const { creditCards, onEdit, onSetDefault, onAddCreditCard } = params;
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">Credit Cards ({creditCards.length})</h2>
        <button
          type="button"
          onClick={onAddCreditCard}
          className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          + Add Card
        </button>
      </div>
      {creditCards.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/80 p-5 text-xs text-muted-foreground">
          Add a Credit Card account to track utilization %, statement cycles, and bill due dates.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          {creditCards.map((card) => (
            <CreditCardItem
              key={card.id}
              card={card}
              onEdit={onEdit}
              onSetDefault={() => onSetDefault(card)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export function CollapsibleCategoriesDirectory(params: {
  activeCategories: FinanceCategory[];
  onOpenBudgetModal?: (focusCategoryId?: string) => void;
  onNewCategory: () => void;
}) {
  const { activeCategories, onOpenBudgetModal, onNewCategory } = params;
  const [open, setOpen] = useState(false);

  return (
    <section className="rounded-2xl border border-border/80 bg-card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-muted/30 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Tag className="w-4 h-4 text-muted-foreground shrink-0" />
          <span className="text-sm font-semibold text-foreground truncate">
            Categories &amp; Budgets ({activeCategories.length})
          </span>
        </div>
        {open ? (
          <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        )}
      </button>

      {open && (
        <div className="px-5 pb-5 pt-3 border-t border-border/60 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Manage custom spending categories or configure monthly budget caps.
            </p>
            <div className="flex items-center gap-2">
              {onOpenBudgetModal && (
                <Button type="button" size="sm" variant="outline" onClick={() => onOpenBudgetModal()} className="h-8 px-3 rounded-xl gap-1.5 text-xs">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Edit Envelopes</span>
                </Button>
              )}
              <Button type="button" size="sm" onClick={onNewCategory} className="h-8 px-3 rounded-xl gap-1.5 text-xs">
                <Plus className="w-3.5 h-3.5" />
                <span>New Category</span>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {activeCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => onOpenBudgetModal?.(cat.id)}
                className="px-3 py-2 rounded-xl border border-border/70 bg-background hover:bg-muted/40 flex items-center gap-2 text-left transition-colors"
              >
                <span
                  className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${cat.color}16`, color: cat.color }}
                >
                  <CategoryIcon name={cat.icon} className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground truncate">{cat.name}</p>
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    {cat.monthlyBudgetLimit > 0 ? <FinanceAmount value={cat.monthlyBudgetLimit} /> : 'No limit'}
                    {cat.rolloverEnabled ? ' · Rollover' : ''}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export function CollapsibleDataManagement({
  onExportCsv,
  onOpenReset,
}: {
  onExportCsv: () => void;
  onOpenReset: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <section className="rounded-2xl border border-border/80 bg-card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-muted/30 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Download className="w-4 h-4 text-muted-foreground shrink-0" />
          <span className="text-sm font-semibold text-foreground truncate">
            Data Management &amp; Fresh Start
          </span>
        </div>
        {open ? (
          <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        )}
      </button>

      {open && (
        <div className="px-5 pb-5 pt-3 border-t border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-xs text-muted-foreground">
            Export all transactions to a CSV spreadsheet or reset all accounts to ₹0 for a fresh cycle.
          </p>
          <div className="flex items-center gap-2.5 w-full sm:w-auto shrink-0">
            <Button type="button" variant="outline" onClick={onExportCsv} className="h-9 flex-1 sm:flex-initial gap-2 text-xs font-semibold rounded-xl">
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onOpenReset}
              className="h-9 flex-1 sm:flex-initial gap-2 text-xs font-semibold text-rose-500 hover:text-rose-600 border-rose-200/60 hover:border-rose-300 dark:border-rose-900/40 rounded-xl"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset to ₹0</span>
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
