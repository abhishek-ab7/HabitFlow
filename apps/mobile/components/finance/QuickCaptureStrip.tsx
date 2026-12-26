import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import {
  AlertTriangle,
  Check,
  ClipboardPaste,
  Cpu,
  Plus,
  ScanLine,
  Sparkles,
  X,
} from 'lucide-react-native';
import {
  generateUuid,
  getIstIsoDate,
  parseOfflineMultiExpenseText,
  parseSmsOrNotificationBatch,
  type FinanceAccount,
  type FinanceCategorizationRule,
  type FinanceCategory,
  type FinanceTransaction,
  type MonthlyCommitment,
} from '@habitflow/core';
import { useFinanceStore, usePlatform } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { getClipboardText } from '../../native-modules/android-sms-capture';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button } from '../ui';
import { FinanceAmount } from './shared/FinancePrivacyContext';

export interface QuickCaptureStripProps {
  onOpenScanReceipt: () => void;
  onOpenAddTransaction: () => void;
}

export interface QuickReviewItem {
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
  tags?: string[];
  notes?: string;
  duplicateReason?: string;
  sourceLabel: 'SMS' | 'Offline AI';
}

export function parseQuickCaptureText(params: {
  rawText: string;
  categories: FinanceCategory[];
  accounts: FinanceAccount[];
  rules: FinanceCategorizationRule[];
  existingTransactions: FinanceTransaction[];
  commitments: MonthlyCommitment[];
  preferredSource?: 'SMS' | 'Offline AI';
}): QuickReviewItem[] {
  const {
    rawText,
    categories,
    accounts,
    rules,
    existingTransactions,
    commitments,
    preferredSource = 'SMS',
  } = params;
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const activeCategories = categories.filter((c) => !c.archived && !c.deletedAt);
  const activeAccounts = accounts.filter((a) => !a.archived && !a.deletedAt);
  const todayIso = getIstIsoDate();

  const normalizedForSms = trimmed.replace(/₹\s*/g, 'Rs. ');
  const smsResults =
    preferredSource === 'SMS'
      ? parseSmsOrNotificationBatch(
          normalizedForSms,
          activeCategories,
          activeAccounts,
          existingTransactions,
          rules
        )
      : [];

  const offlineResults = parseOfflineMultiExpenseText(trimmed, {
    todayIso,
    categories: activeCategories,
    accounts: activeAccounts,
    rules,
    existingTransactions,
    commitments,
  });

  const smsMerged: QuickReviewItem[] = [];

  for (const sms of smsResults) {
    smsMerged.push({
      id: sms.id || generateUuid(),
      selected: !sms.isDuplicate,
      title: sms.title,
      merchantName: sms.rawMerchant || sms.title,
      amount: sms.amount,
      type: sms.type === 'transfer' ? 'expense' : sms.type,
      categoryId: sms.categoryId || activeCategories[0]?.id || '',
      categorySlug: sms.categorySlug,
      accountId: sms.accountId || activeAccounts[0]?.id || '',
      date: sms.date || todayIso,
      referenceId: sms.referenceId,
      tags: sms.tags,
      notes: sms.referenceId ? `Ref: ${sms.referenceId}` : undefined,
      duplicateReason: sms.isDuplicate ? 'Matching transaction already exists' : undefined,
      sourceLabel: 'SMS',
    });
  }

  const merged: QuickReviewItem[] = [...smsMerged];

  for (const off of offlineResults) {
    const alreadyMatched = smsMerged.some((existing) => {
      if (off.referenceId && existing.referenceId === off.referenceId) return true;
      const closeAmt = Math.abs(existing.amount - off.amount) <= Math.max(1, off.amount * 0.01);
      return closeAmt && existing.date === off.date;
    });
    if (alreadyMatched) continue;

    merged.push({
      id: off.id || generateUuid(),
      selected: !off.duplicateWarning,
      title: off.title,
      merchantName: off.merchantName,
      amount: off.amount,
      type: off.type,
      categoryId: off.categoryId || activeCategories[0]?.id || '',
      categorySlug: off.categorySlug,
      accountId: off.accountId || activeAccounts[0]?.id || '',
      date: off.date || todayIso,
      referenceId: off.referenceId,
      tags: off.tags,
      notes: off.referenceId ? `Ref: ${off.referenceId}` : undefined,
      duplicateReason: off.duplicateWarning?.reason,
      sourceLabel: preferredSource,
    });
  }

  return merged;
}

export function QuickCaptureStrip({
  onOpenScanReceipt,
  onOpenAddTransaction,
}: QuickCaptureStripProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { notifier } = usePlatform();

  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const transactions = useFinanceStore((s) => s.transactions);
  const rules = useFinanceStore((s) => s.financeCategorizationRules);
  const commitments = useFinanceStore((s) => s.monthlyCommitments);
  const createTransaction = useFinanceStore((s) => s.createTransaction);

  const [reviewItems, setReviewItems] = useState<QuickReviewItem[]>([]);
  const [trayMode, setTrayMode] = useState<'none' | 'paste_box' | 'offline_ai' | 'review'>('none');
  const [inputText, setInputText] = useState('');
  const [statusBadge, setStatusBadge] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const pasteInputRef = useRef<TextInput | null>(null);

  const activeCategories = useMemo(
    () => categories.filter((c) => !c.archived && !c.deletedAt),
    [categories]
  );
  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived && !a.deletedAt),
    [accounts]
  );

  const runParseIntoTray = useCallback(
    (rawText: string, source: 'SMS' | 'Offline AI'): boolean => {
      const items = parseQuickCaptureText({
        rawText,
        categories: activeCategories,
        accounts: activeAccounts,
        rules,
        existingTransactions: transactions,
        commitments,
        preferredSource: source,
      });

      if (items.length === 0) return false;

      setReviewItems(items);
      setTrayMode('review');
      setStatusBadge(
        source === 'Offline AI' ? 'Parsed Offline (On-Device)' : `Parsed ${items.length} item(s)`
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined
      );
      return true;
    },
    [activeAccounts, activeCategories, commitments, rules, transactions]
  );

  const handlePasteSmsPress = useCallback(async () => {
    void Haptics.selectionAsync().catch(() => undefined);
    let clipText = '';
    try {
      clipText = (await Clipboard.getStringAsync()).trim();
    } catch {
      clipText = '';
    }
    if (!clipText) {
      clipText = (await getClipboardText()).trim();
    }

    if (clipText && runParseIntoTray(clipText, 'SMS')) {
      return;
    }

    setInputText(clipText);
    setTrayMode('paste_box');
    setStatusBadge(
      clipText
        ? 'No expense amount detected in clipboard — edit or paste SMS below.'
        : 'Clipboard is empty — paste bank SMS below.'
    );
    setTimeout(() => pasteInputRef.current?.focus(), 60);
  }, [runParseIntoTray]);

  const handleOfflineAiPress = useCallback(() => {
    void Haptics.selectionAsync().catch(() => undefined);
    if (trayMode === 'offline_ai') {
      setTrayMode('none');
      setStatusBadge(null);
      return;
    }
    setInputText('');
    setStatusBadge(null);
    setTrayMode('offline_ai');
  }, [trayMode]);

  const handleSubmitInlineInput = useCallback(
    (source: 'SMS' | 'Offline AI') => {
      const clean = inputText.trim();
      if (!clean) return;
      if (!runParseIntoTray(clean, source)) {
        setStatusBadge('Could not detect an amount. Try e.g. "chai 20, samosa 30".');
      }
    },
    [inputText, runParseIntoTray]
  );

  const handlePasteBoxChange = useCallback(
    (nextVal: string) => {
      const prevLen = inputText.length;
      setInputText(nextVal);
      if (
        trayMode === 'paste_box' &&
        nextVal.trim().length >= 12 &&
        nextVal.length - prevLen >= 10 &&
        /(?:\u20B9|rs\.?|inr|\d+(?:[.,]\d+)?)/i.test(nextVal)
      ) {
        runParseIntoTray(nextVal, 'SMS');
      }
    },
    [inputText.length, runParseIntoTray, trayMode]
  );

  const selectedItems = useMemo(() => reviewItems.filter((i) => i.selected), [reviewItems]);

  const handleSaveAll = useCallback(async () => {
    if (selectedItems.length === 0 || isSaving) return;
    setIsSaving(true);
    try {
      const fallbackCat = activeCategories[0]?.id ?? 'other';
      const fallbackAcc =
        activeAccounts.find((a) => a.isDefault)?.id ?? activeAccounts[0]?.id ?? 'default';

      for (const item of selectedItems) {
        const mergedTags = Array.from(
          new Set([
            ...(item.tags ?? []),
            ...(item.referenceId ? [`ref:${item.referenceId}`] : []),
          ])
        );
        await createTransaction({
          title: item.title,
          merchantName: item.merchantName,
          amount: item.amount,
          type: item.type,
          categoryId: item.categoryId || fallbackCat,
          accountId: item.accountId || fallbackAcc,
          date: item.date,
          notes: item.notes,
          tags: mergedTags.length > 0 ? mergedTags : undefined,
          needsReview: false,
        });
      }

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined
      );
      notifier.success(
        `Saved ${selectedItems.length} transaction${selectedItems.length === 1 ? '' : 's'}.`
      );
      setReviewItems([]);
      setInputText('');
      setStatusBadge(null);
      setTrayMode('none');
    } catch {
      notifier.error('Failed to save quick-captured transactions.');
    } finally {
      setIsSaving(false);
    }
  }, [activeAccounts, activeCategories, createTransaction, isSaving, notifier, selectedItems]);

  const closeTray = () => {
    setTrayMode('none');
    setReviewItems([]);
    setStatusBadge(null);
    setInputText('');
  };

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: tokens.card, borderColor: tokens.border },
      ]}
    >
      <View style={styles.actionsRow}>
        <Pressable
          onPress={() => void handlePasteSmsPress()}
          accessibilityRole="button"
          accessibilityLabel="Paste SMS from clipboard"
          style={[
            styles.actionChip,
            { backgroundColor: `${tokens.primary}15`, borderColor: `${tokens.primary}40` },
          ]}
        >
          <ClipboardPaste size={14} color={tokens.primary} />
          <Text style={[styles.actionLabel, { color: tokens.primary }]} numberOfLines={1}>
            Paste SMS
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            void Haptics.selectionAsync().catch(() => undefined);
            onOpenScanReceipt();
          }}
          accessibilityRole="button"
          accessibilityLabel="Scan receipt or screenshot"
          style={[
            styles.actionChip,
            { backgroundColor: tokens.cardElevated, borderColor: tokens.border },
          ]}
        >
          <ScanLine size={14} color={tokens.foreground} />
          <Text style={[styles.actionLabel, { color: tokens.foreground }]} numberOfLines={1}>
            Scan
          </Text>
        </Pressable>

        <Pressable
          onPress={handleOfflineAiPress}
          accessibilityRole="button"
          accessibilityLabel="Offline AI quick entry"
          style={[
            styles.actionChip,
            {
              backgroundColor:
                trayMode === 'offline_ai' ? `${tokens.warning}18` : tokens.cardElevated,
              borderColor: trayMode === 'offline_ai' ? tokens.warning : tokens.border,
            },
          ]}
        >
          <Sparkles
            size={14}
            color={trayMode === 'offline_ai' ? tokens.warning : tokens.foreground}
          />
          <Text
            style={[
              styles.actionLabel,
              { color: trayMode === 'offline_ai' ? tokens.warning : tokens.foreground },
            ]}
            numberOfLines={1}
          >
            Offline AI
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            void Haptics.selectionAsync().catch(() => undefined);
            onOpenAddTransaction();
          }}
          accessibilityRole="button"
          accessibilityLabel="Add transaction"
          style={[
            styles.addBtn,
            { backgroundColor: tokens.primary },
          ]}
        >
          <Plus size={14} color={tokens.primaryForeground} />
          <Text style={[styles.addBtnLabel, { color: tokens.primaryForeground }]}>Add</Text>
        </Pressable>
      </View>

      {trayMode === 'paste_box' || trayMode === 'offline_ai' ? (
        <View
          style={[
            styles.trayBox,
            { backgroundColor: tokens.cardElevated, borderColor: tokens.border },
          ]}
        >
          <View style={styles.trayHeader}>
            <View style={styles.trayTitleRow}>
              <Cpu size={13} color={tokens.primary} />
              <Text style={[styles.trayTitle, { color: tokens.foreground }]}>
                {trayMode === 'paste_box'
                  ? 'Paste SMS / UPI Text'
                  : 'Offline AI Multi-Expense Entry'}
              </Text>
            </View>
            <Pressable onPress={closeTray} hitSlop={8}>
              <X size={15} color={tokens.mutedForeground} />
            </Pressable>
          </View>

          <View style={styles.inlineInputRow}>
            <TextInput
              ref={pasteInputRef}
              value={inputText}
              onChangeText={handlePasteBoxChange}
              onSubmitEditing={() =>
                handleSubmitInlineInput(trayMode === 'paste_box' ? 'SMS' : 'Offline AI')
              }
              returnKeyType="done"
              placeholder={
                trayMode === 'paste_box'
                  ? 'Paste bank SMS or UPI alert...'
                  : 'e.g. "chai 20, samosa 30 and auto 60"'
              }
              placeholderTextColor={tokens.mutedForeground}
              style={[
                styles.inlineInput,
                {
                  color: tokens.foreground,
                  backgroundColor: tokens.input,
                  borderColor: tokens.border,
                },
              ]}
            />
            <Button
              label="Parse"
              size="sm"
              disabled={!inputText.trim()}
              onPress={() =>
                handleSubmitInlineInput(trayMode === 'paste_box' ? 'SMS' : 'Offline AI')
              }
            />
          </View>

          {statusBadge ? (
            <Text style={[styles.statusHint, { color: tokens.mutedForeground }]}>
              {statusBadge}
            </Text>
          ) : null}
        </View>
      ) : null}

      {trayMode === 'review' && reviewItems.length > 0 ? (
        <View
          style={[
            styles.trayBox,
            { backgroundColor: `${tokens.primary}0D`, borderColor: `${tokens.primary}38` },
          ]}
        >
          <View style={styles.trayHeader}>
            <View style={styles.trayTitleRow}>
              <Cpu size={13} color={tokens.primary} />
              <Text style={[styles.trayTitle, { color: tokens.foreground }]}>
                {statusBadge ?? `Review ${reviewItems.length} item(s)`}
              </Text>
            </View>
            <Pressable onPress={closeTray} hitSlop={8}>
              <X size={15} color={tokens.mutedForeground} />
            </Pressable>
          </View>

          <View style={styles.reviewList}>
            {reviewItems.map((item) => {
              const cat = activeCategories.find((c) => c.id === item.categoryId);
              const acc = activeAccounts.find((a) => a.id === item.accountId);
              return (
                <Pressable
                  key={item.id}
                  onPress={() =>
                    setReviewItems((prev) =>
                      prev.map((x) =>
                        x.id === item.id ? { ...x, selected: !x.selected } : x
                      )
                    )
                  }
                  style={[
                    styles.reviewRow,
                    {
                      backgroundColor: tokens.cardElevated,
                      borderColor: item.selected ? tokens.primary : tokens.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.checkbox,
                      {
                        borderColor: item.selected ? tokens.primary : tokens.mutedForeground,
                        backgroundColor: item.selected ? tokens.primary : 'transparent',
                      },
                    ]}
                  >
                    {item.selected ? (
                      <Check size={11} color={tokens.primaryForeground} strokeWidth={3} />
                    ) : null}
                  </View>

                  <View style={styles.reviewMeta}>
                    <Text
                      style={[styles.reviewTitle, { color: tokens.foreground }]}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                    <Text
                      style={[styles.reviewSub, { color: tokens.mutedForeground }]}
                      numberOfLines={1}
                    >
                      {cat?.name ?? item.categorySlug} · {acc?.name ?? 'Default'} · {item.date}
                    </Text>
                    {item.duplicateReason ? (
                      <View style={styles.dupRow}>
                        <AlertTriangle size={11} color={tokens.warning} />
                        <Text
                          style={[styles.dupText, { color: tokens.warning }]}
                          numberOfLines={1}
                        >
                          {item.duplicateReason}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <FinanceAmount
                    value={item.amount}
                    prefix={item.type === 'income' ? '+' : '-'}
                    style={[
                      styles.reviewAmt,
                      {
                        color:
                          item.type === 'income' ? tokens.success : tokens.foreground,
                      },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>

          <Button
            label={
              isSaving
                ? 'Saving...'
                : `Save All (${selectedItems.length})`
            }
            size="sm"
            loading={isSaving}
            disabled={selectedItems.length === 0 || isSaving}
            onPress={() => void handleSaveAll()}
            fullWidth
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: SPACING.sm,
    gap: SPACING.sm,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  actionLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 36,
    paddingHorizontal: 11,
    borderRadius: RADII.md,
  },
  addBtnLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  trayBox: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING.sm,
    gap: SPACING.sm,
  },
  trayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  trayTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
  },
  trayTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  inlineInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inlineInput: {
    flex: 1,
    height: 38,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 12,
  },
  statusHint: {
    fontSize: 11,
    fontWeight: '500',
  },
  reviewList: {
    gap: 6,
  },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  reviewTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  reviewSub: {
    fontSize: 10,
  },
  dupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dupText: {
    fontSize: 10,
    fontWeight: '600',
    flex: 1,
  },
  reviewAmt: {
    fontSize: 13,
    fontWeight: '800',
  },
});
