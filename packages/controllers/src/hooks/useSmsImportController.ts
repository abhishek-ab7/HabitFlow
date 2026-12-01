import { useCallback, useMemo, useState } from 'react';
import {
  parseSmsOrNotificationBatch,
  type ParsedSmsExpense,
} from '@habitflow/core';
import { usePlatform } from '../platform-context';
import { useFinanceStore } from '../stores/finance-store';

export interface SmsImportCommitResult {
  importedCount: number;
  skippedDuplicates: number;
}

export function useSmsImportController() {
  const { capabilities, notifier, sensory } = usePlatform();

  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const transactions = useFinanceStore((s) => s.transactions);
  const rules = useFinanceStore((s) => s.financeCategorizationRules);
  const createTransaction = useFinanceStore((s) => s.createTransaction);

  const [rawText, setRawText] = useState('');
  const [candidates, setCandidates] = useState<ParsedSmsExpense[]>([]);
  const [isImporting, setIsImporting] = useState(false);

  const parseRawText = useCallback(
    (inputOverride?: string) => {
      const text = (inputOverride ?? rawText).trim();
      if (!text) {
        setCandidates([]);
        return [];
      }
      const parsed = parseSmsOrNotificationBatch(text, categories, accounts, transactions, rules);
      setCandidates(parsed);
      if (parsed.length === 0) {
        notifier.info('No bank transactions detected in the pasted text.');
      } else {
        sensory.trigger('tap');
      }
      return parsed;
    },
    [rawText, categories, accounts, transactions, rules, notifier, sensory]
  );

  const pasteFromClipboardAndParse = useCallback(async () => {
    const clip = await capabilities.readClipboard();
    if (!clip || !clip.trim()) {
      notifier.warning('Clipboard is empty.');
      return [];
    }
    setRawText(clip);
    return parseRawText(clip);
  }, [capabilities, notifier, parseRawText]);

  const toggleCandidate = useCallback((id: string) => {
    setCandidates((prev) => prev.map((c) => (c.id === id ? { ...c, selected: !c.selected } : c)));
  }, []);

  const updateCandidate = useCallback((id: string, patch: Partial<ParsedSmsExpense>) => {
    setCandidates((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);

  const selectAllNonDuplicates = useCallback(() => {
    setCandidates((prev) => prev.map((c) => ({ ...c, selected: !c.isDuplicate })));
  }, []);

  const commitSelected = useCallback(async (): Promise<SmsImportCommitResult> => {
    const selected = candidates.filter((c) => c.selected);
    const skippedDuplicates = candidates.filter((c) => c.isDuplicate && !c.selected).length;
    if (selected.length === 0) {
      return { importedCount: 0, skippedDuplicates };
    }

    setIsImporting(true);
    try {
      const fallbackAccountId = accounts.find((a) => a.isDefault)?.id ?? accounts[0]?.id ?? '';
      const fallbackCategoryId = categories[0]?.id ?? '';
      let importedCount = 0;

      for (const item of selected) {
        const tags = [...(item.tags ?? [])];
        if (item.referenceId && !tags.includes(`ref:${item.referenceId}`)) {
          tags.push(`ref:${item.referenceId}`);
        }
        await createTransaction({
          title: item.title,
          rawMerchant: item.rawMerchant,
          amount: item.amount,
          type: item.type,
          categoryId: item.categoryId || fallbackCategoryId,
          accountId: item.accountId || fallbackAccountId,
          date: item.date,
          notes: item.referenceId ? `SMS Ref: ${item.referenceId}` : undefined,
          tags,
        });
        importedCount++;
      }

      sensory.trigger('coin');
      notifier.success(`Imported ${importedCount} transaction${importedCount === 1 ? '' : 's'}`);
      setCandidates([]);
      setRawText('');
      return { importedCount, skippedDuplicates };
    } finally {
      setIsImporting(false);
    }
  }, [candidates, accounts, categories, createTransaction, sensory, notifier]);

  const stats = useMemo(
    () => ({
      totalDetected: candidates.length,
      selectedCount: candidates.filter((c) => c.selected).length,
      duplicateCount: candidates.filter((c) => c.isDuplicate).length,
      selectedAmount: candidates
        .filter((c) => c.selected)
        .reduce((sum, c) => sum + c.amount, 0),
    }),
    [candidates]
  );

  const clear = useCallback(() => {
    setRawText('');
    setCandidates([]);
  }, []);

  return {
    rawText,
    setRawText,
    candidates,
    stats,
    isImporting,
    parseRawText,
    pasteFromClipboardAndParse,
    toggleCandidate,
    updateCandidate,
    selectAllNonDuplicates,
    commitSelected,
    clear,
  };
}
