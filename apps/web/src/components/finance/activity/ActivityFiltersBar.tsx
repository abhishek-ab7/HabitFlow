'use client';

import React from 'react';
import {
  Search,
  Download,
  Upload,
  MessageSquareText,
  X,
  FileBarChart2,
  SlidersHorizontal,
  MoreHorizontal,
} from 'lucide-react';
import type { FinanceAccount, FinanceCategory, FinanceFilterState, FinanceTransactionType } from '@/lib/types';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const TYPE_OPTIONS: Array<{ id: 'all' | FinanceTransactionType; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'expense', label: 'Expense' },
  { id: 'income', label: 'Income' },
  { id: 'investment', label: 'Invest' },
  { id: 'transfer', label: 'Transfer' },
];

const RANGE_PRESETS = [
  { id: 'month', label: 'Month' },
  { id: '30d', label: '30d' },
  { id: '90d', label: '90d' },
] as const;

function countActiveSecondaryFilters(filters: FinanceFilterState): number {
  let count = 0;
  if (filters.categoryId !== 'all') count += 1;
  if (filters.accountId !== 'all') count += 1;
  if (filters.needsReview === 'only_review') count += 1;
  if (filters.dateFrom || filters.dateTo) count += 1;
  if (typeof filters.minAmount === 'number' || typeof filters.maxAmount === 'number') count += 1;
  return count;
}

function ActiveFilterChips(params: {
  filters: FinanceFilterState;
  categories: FinanceCategory[];
  accounts: FinanceAccount[];
  setFilters: (patch: Partial<FinanceFilterState>) => void;
  resetFilters: () => void;
}) {
  const { filters, categories, accounts, setFilters, resetFilters } = params;
  const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];

  if (filters.categoryId !== 'all') {
    const name = categories.find((c) => c.id === filters.categoryId)?.name || 'Category';
    chips.push({ key: 'cat', label: `Category: ${name}`, onRemove: () => setFilters({ categoryId: 'all' }) });
  }
  if (filters.accountId !== 'all') {
    const name = accounts.find((a) => a.id === filters.accountId)?.name || 'Account';
    chips.push({ key: 'acc', label: `Account: ${name}`, onRemove: () => setFilters({ accountId: 'all' }) });
  }
  if (filters.needsReview === 'only_review') {
    chips.push({ key: 'review', label: 'Needs Review', onRemove: () => setFilters({ needsReview: 'all' }) });
  }
  if (filters.dateFrom || filters.dateTo) {
    chips.push({
      key: 'date',
      label: `${filters.dateFrom || '…'} → ${filters.dateTo || '…'}`,
      onRemove: () => setFilters({ dateFrom: undefined, dateTo: undefined }),
    });
  }
  if (typeof filters.minAmount === 'number' || typeof filters.maxAmount === 'number') {
    const min = typeof filters.minAmount === 'number' ? `₹${filters.minAmount}` : '₹0';
    const max = typeof filters.maxAmount === 'number' ? `₹${filters.maxAmount}` : 'Any';
    chips.push({
      key: 'amt',
      label: `Amount: ${min}–${max}`,
      onRemove: () => setFilters({ minAmount: undefined, maxAmount: undefined }),
    });
  }

  if (chips.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-border/60">
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={chip.onRemove}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-muted/70 hover:bg-muted text-xs font-medium text-foreground transition-colors"
        >
          <span>{chip.label}</span>
          <X className="w-3 h-3 text-muted-foreground" />
        </button>
      ))}
      <button
        type="button"
        onClick={resetFilters}
        className="px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
      >
        Clear all
      </button>
    </div>
  );
}

export function ActivityFiltersBar(params: {
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  csvFileInputRef: React.RefObject<HTMLInputElement | null>;
  filters: FinanceFilterState;
  setFilters: (patch: Partial<FinanceFilterState>) => void;
  resetFilters: () => void;
  hasActiveFilters: boolean;
  showAdvancedFilters: boolean;
  setShowAdvancedFilters: React.Dispatch<React.SetStateAction<boolean>>;
  activeRangePreset: 'month' | '30d' | '90d' | 'custom';
  onApplyDatePreset: (preset: 'month' | '30d' | '90d') => void;
  categories: FinanceCategory[];
  accounts: FinanceAccount[];
  onOpenReport: () => void;
  onOpenSmsImport: () => void;
  onCsvFileSelected: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onExportCsv: () => void;
}) {
  const {
    searchInputRef,
    csvFileInputRef,
    filters,
    setFilters,
    resetFilters,
    showAdvancedFilters,
    setShowAdvancedFilters,
    activeRangePreset,
    onApplyDatePreset,
    categories,
    accounts,
    onOpenReport,
    onOpenSmsImport,
    onCsvFileSelected,
    onExportCsv,
  } = params;

  const secondaryCount = countActiveSecondaryFilters(filters);

  return (
    <div className="sticky top-[56px] md:top-[64px] z-20 rounded-2xl border border-border/80 bg-card/95 backdrop-blur-md p-3 sm:p-3.5 space-y-2.5">
      <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            ref={searchInputRef}
            value={filters.searchQuery}
            onChange={(e) => setFilters({ searchQuery: e.target.value })}
            placeholder="Search merchant, title, or #tag... (press /)"
            className="pl-9 h-9 rounded-xl text-xs sm:text-sm"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-muted/75 overflow-x-auto no-swipe flex-1 sm:flex-initial">
            {TYPE_OPTIONS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilters({ type: t.id })}
                className={`h-8 px-2.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  filters.type === t.id
                    ? 'bg-background text-foreground shadow-xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <Popover open={showAdvancedFilters} onOpenChange={setShowAdvancedFilters}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={`h-9 px-3 rounded-xl gap-1.5 text-xs font-medium shrink-0 ${
                  secondaryCount > 0 ? 'border-primary/60 text-primary bg-primary/5' : 'border-border/80'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filters</span>
                {secondaryCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground text-[10px] font-semibold leading-none tabular-nums">
                    {secondaryCount}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 rounded-2xl p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">Filter Activity</span>
                {secondaryCount > 0 && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    Reset all
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="filter-category" className="text-[11px] font-medium text-muted-foreground block">
                    Category
                  </label>
                  <select
                    id="filter-category"
                    value={filters.categoryId}
                    onChange={(e) => setFilters({ categoryId: e.target.value })}
                    className="w-full h-9 px-2 text-xs font-medium rounded-xl border border-input bg-background text-foreground"
                  >
                    <option value="all">All</option>
                    {categories.filter((c) => !c.deletedAt).map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="filter-account" className="text-[11px] font-medium text-muted-foreground block">
                    Account
                  </label>
                  <select
                    id="filter-account"
                    value={filters.accountId}
                    onChange={(e) => setFilters({ accountId: e.target.value })}
                    className="w-full h-9 px-2 text-xs font-medium rounded-xl border border-input bg-background text-foreground"
                  >
                    <option value="all">All</option>
                    {accounts.filter((a) => !a.deletedAt).map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-medium text-foreground">Only entries needing review</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={filters.needsReview === 'only_review'}
                  onClick={() =>
                    setFilters({
                      needsReview: filters.needsReview === 'only_review' ? 'all' : 'only_review',
                    })
                  }
                  className={`h-6 w-10 rounded-full p-0.5 transition-colors ${
                    filters.needsReview === 'only_review' ? 'bg-primary' : 'bg-muted'
                  }`}
                >
                  <span
                    className={`block h-5 w-5 rounded-full bg-background shadow-xs transition-transform ${
                      filters.needsReview === 'only_review' ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-muted-foreground block">Date Range</span>
                <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-muted">
                  {RANGE_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onApplyDatePreset(p.id)}
                      className={`h-7 text-xs font-medium rounded-lg transition-colors ${
                        activeRangePreset === p.id
                          ? 'bg-background text-foreground shadow-xs font-semibold'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Input
                    aria-label="From Date"
                    type="date"
                    value={filters.dateFrom || ''}
                    onChange={(e) => setFilters({ dateFrom: e.target.value || undefined })}
                    className="h-8 text-xs rounded-lg"
                  />
                  <Input
                    aria-label="To Date"
                    type="date"
                    value={filters.dateTo || ''}
                    onChange={(e) => setFilters({ dateTo: e.target.value || undefined })}
                    className="h-8 text-xs rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="filter-min-amt" className="text-[11px] font-medium text-muted-foreground block">
                    Min ₹
                  </label>
                  <Input
                    id="filter-min-amt"
                    type="number"
                    min="0"
                    placeholder="0"
                    value={filters.minAmount ?? ''}
                    onChange={(e) =>
                      setFilters({ minAmount: e.target.value === '' ? undefined : Number(e.target.value) })
                    }
                    className="h-8 text-xs tabular-nums rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="filter-max-amt" className="text-[11px] font-medium text-muted-foreground block">
                    Max ₹
                  </label>
                  <Input
                    id="filter-max-amt"
                    type="number"
                    min="0"
                    placeholder="Any"
                    value={filters.maxAmount ?? ''}
                    onChange={(e) =>
                      setFilters({ maxAmount: e.target.value === '' ? undefined : Number(e.target.value) })
                    }
                    className="h-8 text-xs tabular-nums rounded-lg"
                  />
                </div>
              </div>
            </PopoverContent>
          </Popover>

          <input
            ref={csvFileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={onCsvFileSelected}
            className="hidden"
          />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Activity statement tools"
                className="h-9 w-9 rounded-xl border-border/80 text-muted-foreground hover:text-foreground shrink-0"
              >
                <MoreHorizontal className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded-xl">
              <DropdownMenuItem onClick={onOpenReport} className="gap-2 py-2">
                <FileBarChart2 className="w-4 h-4" />
                <span>Monthly Report</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onOpenSmsImport} className="gap-2 py-2">
                <MessageSquareText className="w-4 h-4" />
                <span>Import SMS</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => csvFileInputRef.current?.click()} className="gap-2 py-2">
                <Upload className="w-4 h-4" />
                <span>Import CSV</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onExportCsv} className="gap-2 py-2">
                <Download className="w-4 h-4" />
                <span>Export CSV</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <ActiveFilterChips
        filters={filters}
        categories={categories}
        accounts={accounts}
        setFilters={setFilters}
        resetFilters={resetFilters}
      />
    </div>
  );
}
