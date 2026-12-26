'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useFinanceStore } from '@/lib/stores/finance-store';
import { useFitnessStore } from '@/lib/stores/fitness';
import { useGamificationStore } from '@/lib/stores/gamification-store';
import { isFitnessModuleEnabled } from '@/lib/workspace-modules';
import {
  classifyCategoryBridgeKind,
  estimateDietBridgePreview,
  executeFinanceFitnessBridge,
  findMatchingSupplementId,
} from '@/lib/fitness/finance-bridge';
import type { FinanceAccount, FinanceCategory, FinanceTransactionType } from '@/lib/types';
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronDown,
  ImagePlus,
  Loader2,
  Pill,
  Sparkles,
  Trash2,
  Upload,
  Utensils,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { CategoryIcon } from './CategoryIcon';
import { CategoryPickerSheet } from './CategoryPickerSheet';
import { FinanceAmount, useFinancePrivacy } from './shared/FinancePrivacyContext';
import { readFileAsBase64 } from './transaction-modal/tx-modal-types';

export interface BatchReceiptReviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialFiles?: File[];
  onSaved?: () => void;
}

interface ApiScannedItem {
  id?: string;
  title?: string;
  merchantName?: string;
  amount: number;
  type?: 'expense' | 'income' | 'investment';
  date?: string;
  categorySlug?: string;
  paymentMethodType?: string;
  referenceId?: string;
  notes?: string;
  confidence?: number;
  fileName?: string;
  sourceImageIndex?: number;
  extractionSource?: 'gemini' | 'offline_ocr';
  isMultiTransactionImage?: boolean;
  duplicateWarning?: {
    existingTxId: string;
    existingTitle: string;
    amount: number;
    date: string;
    reason: string;
  };
}

interface BatchReviewRow {
  id: string;
  selected: boolean;
  title: string;
  merchantName: string;
  amount: number;
  type: 'expense' | 'income' | 'investment';
  categoryId: string;
  categorySlug: string;
  accountId: string;
  date: string;
  referenceId?: string;
  notes?: string;
  tags: string[];
  needsReview: boolean;
  confidence: number;
  fileName?: string;
  sourceImageIndex: number;
  isMultiTransactionImage: boolean;
  duplicateWarning?: ApiScannedItem['duplicateWarning'];
  alsoLogToDiet?: boolean;
  restockSupplement?: boolean;
}

const MAX_IMAGES = 5;

function formatConfidencePercent(confidence: number): number {
  if (!Number.isFinite(confidence) || confidence <= 0) return 90;
  return confidence <= 1 ? Math.round(confidence * 100) : Math.round(confidence);
}

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function cycleTransactionType(current: BatchReviewRow['type']): BatchReviewRow['type'] {
  if (current === 'expense') return 'income';
  if (current === 'income') return 'investment';
  return 'expense';
}

function mapApiItemToReviewRow(params: {
  item: ApiScannedItem;
  idx: number;
  files: File[];
  categories: FinanceCategory[];
  accounts: FinanceAccount[];
  todayIso: string;
  applyCategorizationRules: (text: string) => {
    categoryId?: string;
    cleanMerchantName?: string;
    tags?: string[];
  };
}): BatchReviewRow {
  const { item, idx, files, categories, accounts, todayIso, applyCategorizationRules } = params;
  const rawTitle = (item.merchantName || item.title || 'Scanned Receipt').trim();
  const ruleMatch = applyCategorizationRules(`${rawTitle} ${item.notes || ''}`.trim());
  const cleanTitle = (ruleMatch.cleanMerchantName || item.title || rawTitle).trim();
  const catByRule = ruleMatch.categoryId
    ? categories.find((c) => c.id === ruleMatch.categoryId)
    : undefined;
  const catBySlug = categories.find((c) => c.slug === item.categorySlug);
  const resolvedCat = catByRule ?? catBySlug ?? categories[0];

  const accByMethod = accounts.find((a) => a.type === item.paymentMethodType);
  const defaultAcc = accounts.find((a) => a.isDefault) ?? accounts[0];
  const resolvedAcc = accByMethod ?? defaultAcc;

  const sourceImageIndex =
    typeof item.sourceImageIndex === 'number' && Number.isFinite(item.sourceImageIndex)
      ? Math.min(Math.max(0, Math.trunc(item.sourceImageIndex)), Math.max(0, files.length - 1))
      : Math.min(idx, Math.max(0, files.length - 1));

  const txType: BatchReviewRow['type'] =
    item.type === 'income' || item.type === 'investment' ? item.type : 'expense';

  return {
    id: item.id || crypto.randomUUID(),
    selected: !item.duplicateWarning,
    title: cleanTitle,
    merchantName: (item.merchantName || cleanTitle).trim(),
    amount: Math.round(Number(item.amount) * 100) / 100,
    type: txType,
    categoryId: resolvedCat?.id || '',
    categorySlug: resolvedCat?.slug || item.categorySlug || 'shopping-personal-care',
    accountId: resolvedAcc?.id || '',
    date: /^\d{4}-\d{2}-\d{2}$/.test(item.date || '') ? item.date! : todayIso,
    referenceId: item.referenceId,
    notes: item.notes,
    tags: Array.from(new Set(['receipt-scan', ...(ruleMatch.tags ?? [])])),
    needsReview: !ruleMatch.categoryId,
    confidence: Number(item.confidence) || 0.9,
    fileName: item.fileName || files[sourceImageIndex]?.name,
    sourceImageIndex,
    isMultiTransactionImage: Boolean(item.isMultiTransactionImage),
    duplicateWarning: item.duplicateWarning,
  };
}

function ImagePreviewStrip({
  files,
  previewUrls,
  onRemove,
  onAddMore,
  disabled,
}: {
  files: File[];
  previewUrls: string[];
  onRemove: (idx: number) => void;
  onAddMore: () => void;
  disabled: boolean;
}) {
  if (files.length === 0) return null;
  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-1">
      {files.map((file, idx) => (
        <div
          key={`${file.name}-${file.size}-${idx}`}
          className="relative w-14 h-14 rounded-xl border border-border overflow-hidden bg-muted shrink-0 group"
        >
          {previewUrls[idx] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrls[idx]}
              alt={`Attached screenshot ${idx + 1}: ${file.name}`}
              className="w-full h-full object-cover"
            />
          ) : null}
          <span className="absolute left-1 bottom-1 px-1 rounded bg-black/70 text-white text-[10px] font-mono">
            #{idx + 1}
          </span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onRemove(idx)}
            aria-label={`Remove image ${file.name}`}
            className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center opacity-90 hover:opacity-100"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      ))}
      {files.length < MAX_IMAGES && (
        <button
          type="button"
          disabled={disabled}
          onClick={onAddMore}
          aria-label="Add more screenshots"
          className="w-14 h-14 rounded-xl border border-dashed border-border hover:border-primary/60 flex flex-col items-center justify-center text-muted-foreground hover:text-foreground shrink-0 transition-colors"
        >
          <ImagePlus className="w-4 h-4" />
          <span className="text-[10px] mt-0.5">{files.length}/{MAX_IMAGES}</span>
        </button>
      )}
    </div>
  );
}

function BatchReviewRowCard(props: {
  row: BatchReviewRow;
  categories: FinanceCategory[];
  accounts: FinanceAccount[];
  isPrivate: boolean;
  isFitnessEnabled: boolean;
  isEditingAmount: boolean;
  onStartEditAmount: () => void;
  onStopEditAmount: () => void;
  onUpdateRow: (patch: Partial<BatchReviewRow>) => void;
  onOpenCategoryPicker: () => void;
}) {
  const {
    row,
    categories,
    accounts,
    isPrivate,
    isFitnessEnabled,
    isEditingAmount,
    onStartEditAmount,
    onStopEditAmount,
    onUpdateRow,
    onOpenCategoryPicker,
  } = props;

  const cat = categories.find((c) => c.id === row.categoryId);
  const catOrSlug = cat ?? (row.categorySlug ? { slug: row.categorySlug, name: row.categorySlug } : null);
  const bridgeKind =
    isFitnessEnabled && row.type === 'expense' ? classifyCategoryBridgeKind(catOrSlug) : 'none';
  const dietPreview =
    bridgeKind !== 'none'
      ? estimateDietBridgePreview(row.title, row.amount, bridgeKind === 'junk')
      : null;

  return (
    <div
      className={`rounded-2xl border p-3.5 space-y-2.5 transition-colors ${
        row.duplicateWarning
          ? 'border-amber-500/45 bg-amber-500/5'
          : row.selected
            ? 'border-primary/40 bg-card'
            : 'border-border bg-muted/30 opacity-75'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          onClick={() => onUpdateRow({ selected: !row.selected })}
          aria-label={row.selected ? `Deselect ${row.title}` : `Select ${row.title}`}
          className={`mt-1 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
            row.selected
              ? 'bg-primary border-primary text-primary-foreground'
              : 'border-input bg-background'
          }`}
        >
          {row.selected && <Check className="w-3.5 h-3.5" />}
        </button>

        <div className="flex-1 min-w-0 grid grid-cols-12 gap-2">
          <div className="col-span-7">
            <Input
              value={row.title}
              onChange={(e) => onUpdateRow({ title: e.target.value, merchantName: e.target.value })}
              aria-label="Merchant or title"
              className="h-9 text-xs sm:text-sm font-medium rounded-lg"
            />
          </div>
          <div className="col-span-5">
            {isPrivate && !isEditingAmount ? (
              <button
                type="button"
                onClick={onStartEditAmount}
                aria-label={`Reveal and edit amount for ${row.title}`}
                className="w-full h-9 px-3 rounded-lg border border-input bg-background text-right text-xs sm:text-sm font-bold hover:border-primary/60 transition-colors"
              >
                <FinanceAmount value={row.amount} />
              </button>
            ) : (
              <Input
                type="number"
                min="1"
                step="any"
                autoFocus={isPrivate && isEditingAmount}
                onBlur={onStopEditAmount}
                value={row.amount || ''}
                onChange={(e) =>
                  onUpdateRow({ amount: Math.max(0, parseFloat(e.target.value) || 0) })
                }
                aria-label="Amount"
                className="h-9 text-xs sm:text-sm font-mono tabular-nums font-bold text-right rounded-lg"
              />
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pl-7">
        <button
          type="button"
          onClick={onOpenCategoryPicker}
          className="h-8 px-2.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium flex items-center gap-1.5 transition-colors"
        >
          <CategoryIcon name={cat?.icon} className="w-3.5 h-3.5" style={{ color: cat?.color }} />
          <span>{cat?.name || 'Category'}</span>
          <ChevronDown className="w-3 h-3 text-muted-foreground" />
        </button>

        <select
          value={row.accountId}
          onChange={(e) => onUpdateRow({ accountId: e.target.value })}
          aria-label="Account"
          className="h-8 px-2 text-xs rounded-lg border border-border bg-background text-foreground max-w-[140px]"
        >
          {accounts
            .filter((a) => !a.deletedAt && !a.archived)
            .map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name}
              </option>
            ))}
        </select>

        <button
          type="button"
          onClick={() => onUpdateRow({ type: cycleTransactionType(row.type) })}
          className={`h-8 px-2.5 rounded-lg text-xs font-semibold capitalize ${
            row.type === 'income'
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : row.type === 'investment'
                ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
                : 'bg-muted text-foreground'
          }`}
        >
          {row.type}
        </button>

        <input
          type="date"
          value={row.date}
          onChange={(e) => onUpdateRow({ date: e.target.value })}
          aria-label="Transaction date"
          className="h-8 px-2 text-xs font-mono tabular-nums rounded-lg border border-border bg-background text-foreground"
        />
      </div>

      <div className="pl-7 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        <span className="px-2 py-0.5 rounded-full bg-muted/70 text-foreground font-medium tabular-nums">
          {formatConfidencePercent(row.confidence)}% conf
        </span>
        {row.fileName && (
          <span className="truncate max-w-[150px]">
            Img #{row.sourceImageIndex + 1} · {row.fileName}
          </span>
        )}
        {row.isMultiTransactionImage && (
          <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
            Multi-tx screen
          </span>
        )}
        <button
          type="button"
          aria-pressed={row.needsReview}
          onClick={() => onUpdateRow({ needsReview: !row.needsReview })}
          className={`ml-auto px-2 py-0.5 rounded-full border text-[11px] font-medium transition-colors ${
            row.needsReview
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
              : 'border-border bg-background text-muted-foreground hover:text-foreground'
          }`}
        >
          {row.needsReview ? 'Needs Review' : 'Verified'}
        </button>
      </div>

      {bridgeKind !== 'none' && dietPreview && (
        <div className="pl-7 flex flex-wrap items-center gap-2">
          {bridgeKind === 'junk' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-[11px] font-medium text-amber-700 dark:text-amber-300">
              <Utensils className="w-3 h-3" />
              Auto-logs ~{dietPreview.calories} kcal to Diet
            </span>
          )}
          {bridgeKind === 'food_dining' && (
            <button
              type="button"
              aria-pressed={Boolean(row.alsoLogToDiet)}
              onClick={() => onUpdateRow({ alsoLogToDiet: !row.alsoLogToDiet })}
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-medium transition-colors ${
                row.alsoLogToDiet
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                  : 'bg-background border-border text-muted-foreground hover:text-foreground'
              }`}
            >
              <Utensils className="w-3 h-3" />
              Also log ~{dietPreview.calories} kcal
            </button>
          )}
          {bridgeKind === 'health_supplements' && (
            <button
              type="button"
              aria-pressed={Boolean(row.restockSupplement)}
              onClick={() => onUpdateRow({ restockSupplement: !row.restockSupplement })}
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-medium transition-colors ${
                row.restockSupplement
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                  : 'bg-background border-border text-muted-foreground hover:text-foreground'
              }`}
            >
              <Pill className="w-3 h-3" />
              Restock Supplement
            </button>
          )}
        </div>
      )}

      {row.duplicateWarning && (
        <div className="pl-7 flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-300 font-medium">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{row.duplicateWarning.reason} (auto-unchecked)</span>
        </div>
      )}
    </div>
  );
}

export function BatchReceiptReviewModal({
  open,
  onOpenChange,
  initialFiles,
  onSaved,
}: BatchReceiptReviewModalProps): React.JSX.Element {
  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const transactions = useFinanceStore((s) => s.transactions);
  const addTransaction = useFinanceStore((s) => s.addTransaction);
  const applyCategorizationRules = useFinanceStore((s) => s.applyCategorizationRules);
  const loadFinanceData = useFinanceStore((s) => s.loadFinanceData);

  const supplementInventory = useFitnessStore((s) => s.supplementInventory);
  const fitnessHasLoaded = useFitnessStore((s) => s.hasLoaded);
  const loadFitnessData = useFitnessStore((s) => s.loadFitnessData);
  const isFitnessEnabled = isFitnessModuleEnabled(useGamificationStore((s) => s.settings));
  const { isPrivate } = useFinancePrivacy();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const consumedInitialRef = useRef<File[] | undefined>(undefined);

  const [files, setFiles] = useState<File[]>([]);
  const [rows, setRows] = useState<BatchReviewRow[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [editingCategoryRowId, setEditingCategoryRowId] = useState<string | null>(null);
  const [editingAmountRowId, setEditingAmountRowId] = useState<string | null>(null);

  const previewUrls = useMemo(
    () => files.map((file) => (typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(file) : '')),
    [files]
  );

  useEffect(() => {
    return () => {
      previewUrls.forEach((url) => {
        if (url && typeof URL !== 'undefined' && URL.revokeObjectURL) {
          URL.revokeObjectURL(url);
        }
      });
    };
  }, [previewUrls]);

  useEffect(() => {
    if (open && categories.length === 0) void loadFinanceData(undefined, false);
    if (open && isFitnessEnabled && !fitnessHasLoaded) {
      loadFitnessData().catch(() => undefined);
    }
  }, [open, categories.length, loadFinanceData, isFitnessEnabled, fitnessHasLoaded, loadFitnessData]);

  const runBatchScan = useCallback(
    async (targetFiles: File[]) => {
      const clipped = targetFiles.slice(0, MAX_IMAGES);
      if (clipped.length === 0) return;

      setIsScanning(true);
      setScanError(null);
      try {
        const images = await Promise.all(clipped.map(readFileAsBase64));
        const recentTransactions = transactions
          .filter((t) => !t.deletedAt)
          .slice(0, 50)
          .map((t) => ({
            id: t.id,
            title: t.title,
            amount: t.amount,
            date: t.date,
          }));

        const res = await fetch('/api/ai/scan-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            images,
            categories: categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
            recentTransactions,
          }),
        });

        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg = json?.error || 'Could not scan screenshots right now.';
          setScanError(msg);
          toast.error(msg);
          return;
        }

        const apiItems: ApiScannedItem[] = Array.isArray(json?.items) ? json.items : [];
        const todayIso = getTodayIso();
        const mapped = apiItems
          .filter((it) => Number(it.amount) > 0)
          .map((item, idx) =>
            mapApiItemToReviewRow({
              item,
              idx,
              files: clipped,
              categories,
              accounts,
              todayIso,
              applyCategorizationRules,
            })
          );

        setRows(mapped);
        if (mapped.length === 0) {
          setScanError('No valid transactions were found in the attached screenshot(s).');
        } else {
          toast.success(`Extracted ${mapped.length} transaction${mapped.length === 1 ? '' : 's'}`);
        }
      } catch {
        const msg = 'Failed to scan screenshots. Check your connection or try clearer images.';
        setScanError(msg);
        toast.error(msg);
      } finally {
        setIsScanning(false);
      }
    },
    [accounts, applyCategorizationRules, categories, transactions]
  );

  const acceptIncomingFiles = useCallback(
    (incoming: File[], mode: 'replace' | 'append' = 'append') => {
      const imageFiles = incoming.filter(
        (f) => f.size > 0 && (!f.type || f.type.startsWith('image/'))
      );
      if (imageFiles.length === 0) {
        toast.error('Please attach valid image screenshots (PNG, JPG, WebP).');
        return;
      }
      const nextFiles =
        mode === 'replace'
          ? imageFiles.slice(0, MAX_IMAGES)
          : [...files, ...imageFiles].slice(0, MAX_IMAGES);
      setFiles(nextFiles);
      void runBatchScan(nextFiles);
    },
    [files, runBatchScan]
  );

  useEffect(() => {
    if (!open) {
      consumedInitialRef.current = undefined;
      setFiles([]);
      setRows([]);
      setScanError(null);
      setEditingCategoryRowId(null);
      setEditingAmountRowId(null);
      return;
    }

    if (initialFiles && initialFiles.length > 0 && consumedInitialRef.current !== initialFiles) {
      consumedInitialRef.current = initialFiles;
      const clipped = initialFiles.slice(0, MAX_IMAGES);
      setFiles(clipped);
      void runBatchScan(clipped);
    }
  }, [open, initialFiles, runBatchScan]);

  useEffect(() => {
    if (!open) return;
    const handleWindowPaste = (e: ClipboardEvent) => {
      const items = Array.from(e.clipboardData?.items || []);
      const pastedImages: File[] = [];
      for (const item of items) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) pastedImages.push(file);
        }
      }
      if (pastedImages.length === 0 && e.clipboardData?.files?.length) {
        for (const f of Array.from(e.clipboardData.files)) {
          if (f.type.startsWith('image/')) pastedImages.push(f);
        }
      }
      if (pastedImages.length > 0) {
        e.preventDefault();
        acceptIncomingFiles(pastedImages, 'append');
      }
    };
    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [open, acceptIncomingFiles]);

  const updateRow = (id: string, patch: Partial<BatchReviewRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleRemoveImage = (idx: number) => {
    const nextFiles = files.filter((_, i) => i !== idx);
    setFiles(nextFiles);
    if (nextFiles.length === 0) {
      setRows([]);
      setScanError(null);
    } else {
      void runBatchScan(nextFiles);
    }
  };

  const selectedRows = rows.filter((r) => r.selected && r.amount > 0);
  const selectedTotal = selectedRows.reduce((sum, r) => sum + r.amount, 0);
  const allSelected = rows.length > 0 && rows.every((r) => r.selected);

  const handleSaveAll = async () => {
    if (selectedRows.length === 0) {
      toast.error('Select at least one transaction to save');
      return;
    }

    const fallbackCat = categories[0]?.id || 'uncategorized';
    const fallbackAcc = accounts.find((a) => a.isDefault)?.id || accounts[0]?.id || 'default';

    setIsSaving(true);
    try {
      for (const row of selectedRows) {
        const refTag = row.referenceId ? [`ref:${row.referenceId}`] : [];
        const txType: FinanceTransactionType = row.type;
        const createdTx = await addTransaction({
          title: row.title.trim() || 'Scanned Receipt',
          merchantName: row.merchantName.trim() || row.title.trim() || 'Scanned Receipt',
          amount: Number(row.amount),
          type: txType,
          categoryId: row.categoryId || fallbackCat,
          accountId: row.accountId || fallbackAcc,
          date: row.date,
          notes: row.notes || (row.fileName ? `Scanned from ${row.fileName}` : undefined),
          tags: Array.from(new Set([...row.tags, ...refTag])),
          needsReview: row.needsReview,
        });

        if (isFitnessEnabled && txType === 'expense') {
          const cat = categories.find((c) => c.id === (row.categoryId || fallbackCat));
          const bridgeKind = classifyCategoryBridgeKind(
            cat ?? (row.categorySlug ? { slug: row.categorySlug, name: row.categorySlug } : null)
          );
          if (
            (bridgeKind === 'food_dining' && row.alsoLogToDiet) ||
            (bridgeKind === 'health_supplements' && row.restockSupplement)
          ) {
            await executeFinanceFitnessBridge({
              bridgeKind,
              transaction: createdTx,
              alsoLogToDiet: row.alsoLogToDiet,
              restockSupplement: row.restockSupplement,
              supplementId: findMatchingSupplementId(row.title, supplementInventory),
              restockServings: 30,
              newSupplementName: row.title.trim() || undefined,
            });
          }
        }
      }

      toast.success(
        `Saved ${selectedRows.length} transaction${selectedRows.length === 1 ? '' : 's'}`
      );
      onSaved?.();
      onOpenChange(false);
    } catch {
      toast.error('Failed to save some scanned transactions. Please retry.');
    } finally {
      setIsSaving(false);
    }
  };

  const editingCategoryRow = rows.find((r) => r.id === editingCategoryRowId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="p-0 gap-0 overflow-hidden max-w-full sm:max-w-[600px] w-full fixed bottom-0 top-auto left-1/2 -translate-x-1/2 translate-y-0 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 rounded-t-3xl sm:rounded-2xl max-h-[90vh] flex flex-col border-border bg-background"
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-muted-foreground/30" />
        </div>

        <header className="px-5 py-3.5 border-b border-border bg-card flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="text-base font-bold text-foreground truncate">
                Batch Screenshot &amp; Receipt Review
              </DialogTitle>
              <p className="text-xs text-muted-foreground truncate">
                Single receipts or full-screen UPI/bank history (up to 5 images)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="px-5 py-4 overflow-y-auto space-y-4 flex-1">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const dropped = Array.from(e.dataTransfer.files || []);
              if (dropped.length > 0) acceptIncomingFiles(dropped, files.length === 0 ? 'replace' : 'append');
            }}
            className={`rounded-2xl border-2 border-dashed p-4 text-center transition-colors ${
              isDragging
                ? 'border-primary bg-primary/5'
                : 'border-border bg-muted/20 hover:border-primary/40'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.png,.jpg,.jpeg,.webp"
              multiple
              onChange={(e) => {
                const picked = Array.from(e.target.files || []);
                e.target.value = '';
                if (picked.length > 0) acceptIncomingFiles(picked, files.length === 0 ? 'replace' : 'append');
              }}
              className="hidden"
            />
            <div className="flex flex-col items-center gap-2">
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                {isScanning ? <Loader2 className="w-5 h-5 animate-spin" /> : <Upload className="w-5 h-5" />}
              </div>
              <div className="space-y-0.5">
                <p className="text-xs sm:text-sm font-semibold text-foreground">
                  {isScanning
                    ? 'Extracting transactions from screenshots...'
                    : 'Drop screenshots, paste (Ctrl+V), or browse'}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Supports GPay, PhonePe, Paytm, bank statements &amp; bills (1–5 images)
                </p>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isScanning}
                  onClick={() => fileInputRef.current?.click()}
                  className="h-9 px-3.5 rounded-xl text-xs font-semibold gap-1.5"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  {files.length > 0 ? 'Add Screenshots' : 'Choose Images'}
                </Button>
                {files.length > 0 && !isScanning && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setFiles([]);
                      setRows([]);
                      setScanError(null);
                    }}
                    className="h-9 px-2.5 rounded-xl text-xs text-muted-foreground hover:text-rose-600 gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear
                  </Button>
                )}
              </div>
            </div>
          </div>

          <ImagePreviewStrip
            files={files}
            previewUrls={previewUrls}
            onRemove={handleRemoveImage}
            onAddMore={() => fileInputRef.current?.click()}
            disabled={isScanning}
          />

          {scanError && !isScanning && (
            <div role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300 flex items-center justify-between gap-2">
              <span>{scanError}</span>
              {files.length > 0 && (
                <button
                  type="button"
                  onClick={() => void runBatchScan(files)}
                  className="font-semibold underline shrink-0"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          {rows.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  Detected ({rows.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setRows((prev) => prev.map((r) => ({ ...r, selected: !allSelected })))
                  }
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {allSelected ? 'Deselect all' : 'Select all'}
                </button>
              </div>

              <div className="space-y-2.5">
                {rows.map((row) => (
                  <BatchReviewRowCard
                    key={row.id}
                    row={row}
                    categories={categories}
                    accounts={accounts}
                    isPrivate={isPrivate}
                    isFitnessEnabled={isFitnessEnabled}
                    isEditingAmount={editingAmountRowId === row.id}
                    onStartEditAmount={() => setEditingAmountRowId(row.id)}
                    onStopEditAmount={() => setEditingAmountRowId(null)}
                    onUpdateRow={(patch) => updateRow(row.id, patch)}
                    onOpenCategoryPicker={() => setEditingCategoryRowId(row.id)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        <footer className="px-5 py-3.5 border-t border-border bg-background flex items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-muted-foreground">
            {selectedRows.length > 0 ? (
              <span>
                Selected total:{' '}
                <FinanceAmount value={selectedTotal} className="font-bold text-foreground" />
              </span>
            ) : (
              'Attach 1–5 screenshots to review'
            )}
          </div>
          <Button
            type="button"
            disabled={selectedRows.length === 0 || isSaving || isScanning}
            onClick={() => void handleSaveAll()}
            className="h-11 px-5 rounded-xl text-sm font-semibold"
          >
            {isSaving
              ? 'Saving...'
              : `Save ${selectedRows.length || ''} ${selectedRows.length === 1 ? 'Transaction' : 'Transactions'}`.trim()}
          </Button>
        </footer>

        <CategoryPickerSheet
          open={Boolean(editingCategoryRowId)}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) setEditingCategoryRowId(null);
          }}
          selectedCategoryId={editingCategoryRow?.categoryId || ''}
          onSelectCategory={(catId) => {
            if (!editingCategoryRowId) return;
            const cat = categories.find((c) => c.id === catId);
            updateRow(editingCategoryRowId, {
              categoryId: catId,
              categorySlug: cat?.slug || editingCategoryRow?.categorySlug || '',
            });
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
