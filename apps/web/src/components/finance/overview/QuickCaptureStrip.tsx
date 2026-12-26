'use client';

import React, { useEffect, useRef, useState } from 'react';
import { parseOfflineMultiExpenseText } from '@habitflow/core';
import {
  AlertTriangle,
  Camera,
  Check,
  ClipboardPaste,
  Loader2,
  Mic,
  MicOff,
  Plus,
  Send,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { parseSmsOrNotificationBatch } from '@/lib/finance/sms-parser';
import { useFinanceStore } from '@/lib/stores/finance-store';
import type { FinanceTransactionType } from '@/lib/types';
import { FinanceAmount } from '../shared/FinancePrivacyContext';
import type { SpeechRecognitionLike } from '../transaction-modal/tx-modal-types';

export interface QuickCaptureStripProps {
  onOpenBatchScan: () => void;
  onOpenAddTransaction: () => void;
}

interface InlineCaptureDraft {
  id: string;
  selected: boolean;
  title: string;
  merchantName: string;
  amount: number;
  type: FinanceTransactionType;
  categoryId: string;
  categorySlug: string;
  accountId: string;
  date: string;
  referenceId?: string;
  tags: string[];
  rawText: string;
  sourceMode: 'sms' | 'offline_ai';
  duplicateReason?: string;
}

function getSpeechRecCtor() {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function QuickCaptureStrip({
  onOpenBatchScan,
  onOpenAddTransaction,
}: QuickCaptureStripProps): React.JSX.Element {
  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const transactions = useFinanceStore((s) => s.transactions);
  const categorizationRules = useFinanceStore((s) => s.categorizationRules);
  const commitments = useFinanceStore((s) => s.commitments);
  const addTransaction = useFinanceStore((s) => s.addTransaction);

  const [activePanel, setActivePanel] = useState<'none' | 'paste_sms' | 'offline_ai'>('none');
  const [pasteBoxText, setPasteBoxText] = useState('');
  const [offlineAiText, setOfflineAiText] = useState('');
  const [drafts, setDrafts] = useState<InlineCaptureDraft[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const pasteInputRef = useRef<HTMLTextAreaElement | null>(null);
  const offlineInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    if (activePanel === 'paste_sms') {
      setTimeout(() => pasteInputRef.current?.focus(), 40);
    } else if (activePanel === 'offline_ai') {
      setTimeout(() => offlineInputRef.current?.focus(), 40);
    }
  }, [activePanel]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const parseTextIntoDrafts = (rawText: string, preferredMode: 'sms' | 'offline_ai'): InlineCaptureDraft[] => {
    const trimmed = rawText.trim();
    if (!trimmed) return [];

    if (preferredMode === 'sms') {
      const smsHits = parseSmsOrNotificationBatch(
        trimmed,
        categories,
        accounts,
        transactions,
        categorizationRules
      );
      if (smsHits.length > 0) {
        return smsHits.map((item) => ({
          id: item.id,
          selected: item.selected,
          title: item.title,
          merchantName: item.rawMerchant || item.title,
          amount: item.amount,
          type: item.type,
          categoryId: item.categoryId,
          categorySlug: item.categorySlug,
          accountId: item.accountId,
          date: item.date,
          referenceId: item.referenceId,
          tags: Array.from(new Set(['sms-import', ...(item.tags ?? [])])),
          rawText: item.rawText,
          sourceMode: 'sms',
          duplicateReason: item.isDuplicate ? 'Possible duplicate of an existing entry' : undefined,
        }));
      }
    }

    const offlineHits = parseOfflineMultiExpenseText(trimmed, {
      categories,
      accounts,
      rules: categorizationRules,
      existingTransactions: transactions,
      commitments,
    });

    return offlineHits.map((item) => ({
      id: item.id,
      selected: !item.duplicateWarning,
      title: item.title,
      merchantName: item.merchantName,
      amount: item.amount,
      type: item.type,
      categoryId: item.categoryId,
      categorySlug: item.categorySlug,
      accountId: item.accountId,
      date: item.date,
      referenceId: item.referenceId,
      tags: Array.from(new Set(['offline-ai', ...item.tags])),
      rawText: item.rawText,
      sourceMode: 'offline_ai',
      duplicateReason: item.duplicateWarning?.reason,
    }));
  };

  const handlePasteSmsAction = async () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
      try {
        const clipText = await navigator.clipboard.readText();
        if (clipText?.trim()) {
          const parsed = parseTextIntoDrafts(clipText, 'sms');
          if (parsed.length > 0) {
            setDrafts(parsed);
            setActivePanel('none');
            const msg = `Detected ${parsed.length} transaction${parsed.length === 1 ? '' : 's'} from clipboard`;
            setStatusMessage(msg);
            toast.success(msg);
            return;
          }
          setPasteBoxText(clipText);
          setActivePanel('paste_sms');
          setStatusMessage('No transactions detected automatically. Review or edit pasted text.');
          toast.info('No amount detected in clipboard text — edit below');
          return;
        }
      } catch {
        // Fall through to inline auto-focused paste fallback
      }
    }

    setActivePanel((prev) => (prev === 'paste_sms' ? 'none' : 'paste_sms'));
    setStatusMessage('Clipboard unavailable. Paste SMS text into the input box.');
  };

  const handleRunPasteBoxParse = (textValue: string) => {
    const parsed = parseTextIntoDrafts(textValue, 'sms');
    if (parsed.length === 0) {
      setStatusMessage('No valid debit or credit amounts found.');
      toast.info('No valid transaction amounts found in that text');
      return;
    }
    setDrafts(parsed);
    setPasteBoxText('');
    setActivePanel('none');
    setStatusMessage(`Detected ${parsed.length} transaction${parsed.length === 1 ? '' : 's'}`);
  };

  const handleRunOfflineParse = (textValue: string) => {
    const parsed = parseTextIntoDrafts(textValue, 'offline_ai');
    if (parsed.length === 0) {
      setStatusMessage('No amount detected. Try e.g. "chai 20, auto 60".');
      toast.info('Include an amount like "swiggy 340" or "chai 20, samosa 30"');
      return;
    }
    setDrafts(parsed);
    setStatusMessage(`Parsed ${parsed.length} expense${parsed.length === 1 ? '' : 's'} offline`);
  };

  const handleToggleVoice = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const Ctor = getSpeechRecCtor();
    if (!Ctor) {
      toast.error('Voice capture is unavailable in this browser. Type your expense instead.');
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() || '';
        if (transcript) {
          setOfflineAiText(transcript);
          handleRunOfflineParse(transcript);
        }
      };
      rec.onerror = () => {
        setIsListening(false);
        toast.error('Could not capture voice audio.');
      };
      rec.onend = () => setIsListening(false);
      rec.start();
      recognitionRef.current = rec;
      setIsListening(true);
      toast.info('Listening... Say e.g. "chai 20 and auto 60"');
    } catch {
      setIsListening(false);
      toast.error('Failed to start voice input');
    }
  };

  const selectedDrafts = drafts.filter((d) => d.selected && d.amount > 0);
  const selectedTotal = selectedDrafts.reduce((sum, d) => sum + d.amount, 0);

  const handleSaveAll = async () => {
    if (selectedDrafts.length === 0) {
      toast.error('Select at least one entry to save');
      return;
    }

    const fallbackCat = categories[0]?.id || 'uncategorized';
    const fallbackAcc = accounts.find((a) => a.isDefault)?.id || accounts[0]?.id || 'default';

    setIsSaving(true);
    try {
      for (const item of selectedDrafts) {
        const refTag = item.referenceId ? [`ref:${item.referenceId}`] : [];
        await addTransaction({
          title: item.title.trim() || 'Quick Expense',
          merchantName: item.merchantName.trim() || item.title.trim() || 'Quick Expense',
          amount: Number(item.amount),
          type: item.type,
          categoryId: item.categoryId || fallbackCat,
          accountId: item.accountId || fallbackAcc,
          date: item.date,
          needsReview: false,
          notes:
            item.sourceMode === 'sms'
              ? `Quick SMS import: ${item.rawText.slice(0, 140)}`
              : `Quick Offline AI: ${item.rawText.slice(0, 140)}`,
          tags: Array.from(new Set([...item.tags, ...refTag])),
        });
      }

      const msg = `Saved ${selectedDrafts.length} transaction${selectedDrafts.length === 1 ? '' : 's'}`;
      setStatusMessage(msg);
      toast.success(msg);
      setDrafts([]);
      setOfflineAiText('');
      setActivePanel('none');
    } catch {
      toast.error('Failed to save quick capture entries');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section
      aria-label="Quick capture tools"
      className="rounded-2xl border border-border/80 bg-card/85 p-3 space-y-3"
    >
      <div
        role="toolbar"
        aria-label="Quick expense capture actions"
        className="grid grid-cols-2 sm:grid-cols-4 gap-2"
      >
        <button
          type="button"
          onClick={() => void handlePasteSmsAction()}
          aria-pressed={activePanel === 'paste_sms'}
          className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            activePanel === 'paste_sms'
              ? 'border-primary bg-primary/10 text-primary'
              : 'border-border bg-background hover:bg-muted text-foreground'
          }`}
        >
          <ClipboardPaste className="w-3.5 h-3.5 text-primary shrink-0" />
          <span>Paste SMS</span>
        </button>

        <button
          type="button"
          onClick={onOpenBatchScan}
          className="min-h-[42px] px-3 py-2 rounded-xl border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground flex items-center justify-center gap-1.5 transition-colors"
        >
          <Camera className="w-3.5 h-3.5 text-primary shrink-0" />
          <span>Scan Screenshot</span>
        </button>

        <button
          type="button"
          onClick={() => setActivePanel((prev) => (prev === 'offline_ai' ? 'none' : 'offline_ai'))}
          aria-pressed={activePanel === 'offline_ai'}
          className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            activePanel === 'offline_ai'
              ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-border bg-background hover:bg-muted text-foreground'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>Offline AI / Voice</span>
        </button>

        <button
          type="button"
          onClick={onOpenAddTransaction}
          className="min-h-[42px] px-3 py-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>Quick Add</span>
        </button>
      </div>

      {activePanel === 'paste_sms' && (
        <div className="rounded-xl border border-border bg-background p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="quick-paste-sms-input" className="text-xs font-semibold text-foreground">
              Paste SMS or bank alert (auto-parses on paste)
            </label>
            <button
              type="button"
              onClick={() => setActivePanel('none')}
              aria-label="Close paste SMS box"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <textarea
            ref={pasteInputRef}
            id="quick-paste-sms-input"
            rows={2}
            value={pasteBoxText}
            onChange={(e) => setPasteBoxText(e.target.value)}
            onPaste={(e) => {
              const pasted = e.clipboardData?.getData('text') ?? '';
              if (pasted.trim()) {
                e.preventDefault();
                setPasteBoxText(pasted);
                handleRunPasteBoxParse(pasted);
              }
            }}
            placeholder="Paste UPI / bank SMS here..."
            className="w-full rounded-lg border border-input bg-card px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-y"
          />
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              disabled={!pasteBoxText.trim()}
              onClick={() => handleRunPasteBoxParse(pasteBoxText)}
              className="h-8 px-3 rounded-lg text-xs font-semibold"
            >
              Parse SMS
            </Button>
          </div>
        </div>
      )}

      {activePanel === 'offline_ai' && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <WifiOff className="w-3.5 h-3.5" />
              On-Device Offline AI (Hinglish &amp; Multi-Expense)
            </span>
            <button
              type="button"
              onClick={() => setActivePanel('none')}
              aria-label="Close offline AI bar"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              ref={offlineInputRef}
              type="text"
              value={offlineAiText}
              onChange={(e) => setOfflineAiText(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleRunOfflineParse(offlineAiText);
                }
              }}
              aria-label="Offline natural language expense input"
              placeholder='Try "chai 20, samosa 30 and auto 60" or "swiggy 340 kal"'
              className="flex-1 h-9 px-3 rounded-lg border border-input bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <button
              type="button"
              onClick={handleToggleVoice}
              aria-pressed={isListening}
              aria-label={isListening ? 'Stop voice capture' : 'Start voice capture'}
              className={`h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                isListening
                  ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  : 'border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground'
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <Button
              type="button"
              size="sm"
              disabled={!offlineAiText.trim()}
              onClick={() => handleRunOfflineParse(offlineAiText)}
              className="h-9 px-3 rounded-lg text-xs font-semibold gap-1 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              Parse
            </Button>
          </div>
        </div>
      )}

      {drafts.length > 0 && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-semibold text-foreground">
                Quick Review ({drafts.length})
              </span>
              {drafts.some((d) => d.sourceMode === 'offline_ai') && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                  <WifiOff className="w-2.5 h-2.5" />
                  Parsed Offline
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setDrafts([])}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Clear
            </button>
          </div>

          <div className="space-y-1.5 max-h-52 overflow-y-auto">
            {drafts.map((item) => {
              const cat = categories.find((c) => c.id === item.categoryId);
              const acc = accounts.find((a) => a.id === item.accountId);
              return (
                <div
                  key={item.id}
                  className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 text-xs ${
                    item.duplicateReason
                      ? 'border-amber-500/40 bg-amber-500/5'
                      : 'border-border bg-background'
                  }`}
                >
                  <button
                    type="button"
                    aria-label={item.selected ? `Deselect ${item.title}` : `Select ${item.title}`}
                    onClick={() =>
                      setDrafts((prev) =>
                        prev.map((d) => (d.id === item.id ? { ...d, selected: !d.selected } : d))
                      )
                    }
                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                      item.selected
                        ? 'bg-primary border-primary text-primary-foreground'
                        : 'border-input bg-background'
                    }`}
                  >
                    {item.selected && <Check className="w-3 h-3" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-foreground truncate">{item.title}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                        {cat?.name || item.categorySlug}
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground truncate">
                      {acc?.name || 'Default'} · {item.date}
                    </p>
                    {item.duplicateReason && (
                      <p className="text-[10px] text-amber-700 dark:text-amber-300 flex items-center gap-1 mt-0.5">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span className="truncate">{item.duplicateReason}</span>
                      </p>
                    )}
                  </div>

                  <FinanceAmount
                    value={item.amount}
                    className={`font-bold shrink-0 ${
                      item.type === 'income'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-foreground'
                    }`}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-xs text-muted-foreground">
              Total: <FinanceAmount value={selectedTotal} className="font-semibold text-foreground" />
            </span>
            <Button
              type="button"
              size="sm"
              disabled={selectedDrafts.length === 0 || isSaving}
              onClick={() => void handleSaveAll()}
              className="h-9 px-4 rounded-xl text-xs font-semibold gap-1.5"
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isSaving ? 'Saving...' : `Save All (${selectedDrafts.length})`}
            </Button>
          </div>
        </div>
      )}

      <p role="status" className="sr-only">
        {statusMessage}
      </p>
    </section>
  );
}
