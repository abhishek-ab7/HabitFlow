import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Haptics from 'expo-haptics';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Image as ImageIcon,
  Receipt,
  Sparkles,
} from 'lucide-react-native';
import type { ScannedReceiptDraft } from '@habitflow/ai-contracts';
import {
  findDuplicateTransactionWarning,
  generateUuid,
  getIstIsoDate,
  parseOcrTextToTransactions,
} from '@habitflow/core';
import { useFinanceStore, usePlatform } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { recognizeTextFromImage } from '../../native-modules/android-sms-capture';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, EmptyState, ModalSheet } from '../ui';
import { CategoryPickerSheet } from './CategoryPickerSheet';
import { FinanceAmount } from './shared/FinancePrivacyContext';

const MAX_IMAGE_WIDTH = 1400;
const JPEG_COMPRESS_QUALITY = 0.78;
const MAX_BATCH_IMAGES = 5;

export interface ReceiptCameraScannerProps {
  visible: boolean;
  onClose: () => void;
  initialImageUris?: string[];
}

interface EditableScannedRow {
  id: string;
  selected: boolean;
  title: string;
  merchantName: string;
  amountStr: string;
  type: 'expense' | 'income' | 'investment';
  date: string;
  categoryId: string;
  categorySlug: string;
  accountId: string;
  paymentMethodType: 'upi' | 'bank' | 'cash' | 'credit_card' | 'wallet';
  referenceId?: string;
  notes?: string;
  tags?: string[];
  confidence: number;
  sourceImageIndex?: number;
  extractionSource: 'gemini' | 'offline_ocr';
  isMultiTransactionImage?: boolean;
  duplicateWarning?: ScannedReceiptDraft['duplicateWarning'];
}

interface ImageInputSource {
  uri: string;
  width?: number;
  fileName?: string;
}

export function formatConfidencePercent(confidence: number): number {
  if (!Number.isFinite(confidence) || confidence <= 0) return 0;
  const pct = confidence <= 1 ? Math.round(confidence * 100) : Math.round(confidence);
  return Math.min(100, Math.max(0, pct));
}

export function ReceiptCameraScanner({
  visible,
  onClose,
  initialImageUris,
}: ReceiptCameraScannerProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { api, capabilities, notifier } = usePlatform();

  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const transactions = useFinanceStore((s) => s.transactions);
  const rules = useFinanceStore((s) => s.financeCategorizationRules);
  const applyCategorizationRules = useFinanceStore((s) => s.applyCategorizationRules);
  const createTransaction = useFinanceStore((s) => s.createTransaction);

  const [rows, setRows] = useState<EditableScannedRow[]>([]);
  const [committedIds, setCommittedIds] = useState<Record<string, boolean>>({});
  const [isScanning, setIsScanning] = useState(false);
  const [isSavingBatch, setIsSavingBatch] = useState(false);
  const [scanModeLabel, setScanModeLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editingCategoryRowId, setEditingCategoryRowId] = useState<string | null>(null);

  const lastAutoProcessedKeyRef = useRef<string | null>(null);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived && !a.deletedAt),
    [accounts]
  );
  const activeCategories = useMemo(
    () =>
      categories
        .filter((c) => !c.archived && !c.deletedAt)
        .sort((a, b) => a.order - b.order),
    [categories]
  );

  const defaultAccount = useMemo(
    () => activeAccounts.find((a) => a.isDefault) ?? activeAccounts[0],
    [activeAccounts]
  );

  const mapGeminiItemsToRows = useCallback(
    (items: ScannedReceiptDraft[]): EditableScannedRow[] => {
      return items.map((item) => {
        const cleanMerchant = (item.merchantName || item.title || 'Scanned Receipt').trim();
        const ruleMatch = applyCategorizationRules(cleanMerchant);
        const matchedCat =
          (ruleMatch.categoryId
            ? activeCategories.find((c) => c.id === ruleMatch.categoryId)
            : undefined) ??
          activeCategories.find(
            (c) => c.slug.toLowerCase() === (item.categorySlug || '').toLowerCase()
          ) ??
          activeCategories[0];
        const matchedAcc =
          activeAccounts.find((a) => a.type === item.paymentMethodType) ??
          defaultAccount;

        const dupWarning =
          item.duplicateWarning ??
          findDuplicateTransactionWarning({
            existingTransactions: transactions,
            amount: item.amount,
            date: item.date || getIstIsoDate(),
            title: item.title || cleanMerchant,
            referenceId: item.referenceId,
          });

        return {
          id: item.id || generateUuid(),
          selected: !dupWarning,
          title: item.title || cleanMerchant,
          merchantName: cleanMerchant,
          amountStr: item.amount > 0 ? String(item.amount) : '',
          type: item.type || 'expense',
          date: item.date || getIstIsoDate(),
          categoryId: matchedCat?.id ?? '',
          categorySlug: matchedCat?.slug ?? item.categorySlug ?? 'other',
          accountId: matchedAcc?.id ?? '',
          paymentMethodType: item.paymentMethodType || 'upi',
          referenceId: item.referenceId,
          notes: item.notes,
          tags: ruleMatch.tags?.length ? ruleMatch.tags : undefined,
          confidence: item.confidence,
          sourceImageIndex: item.sourceImageIndex,
          extractionSource: item.extractionSource === 'offline_ocr' ? 'offline_ocr' : 'gemini',
          isMultiTransactionImage: item.isMultiTransactionImage,
          duplicateWarning: dupWarning,
        };
      });
    },
    [activeAccounts, activeCategories, applyCategorizationRules, defaultAccount, transactions]
  );

  const runOfflineOcrFallback = useCallback(
    async (sources: ImageInputSource[]): Promise<EditableScannedRow[]> => {
      const todayIso = getIstIsoDate();
      const collected: EditableScannedRow[] = [];

      for (let idx = 0; idx < sources.length; idx += 1) {
        const src = sources[idx];
        const ocr = await recognizeTextFromImage(src.uri);
        if (!ocr || !ocr.fullText.trim()) continue;

        const parsedDrafts = parseOcrTextToTransactions(
          {
            ...ocr,
            fileName: src.fileName ?? `receipt_${idx + 1}.jpg`,
            sourceImageIndex: idx,
          },
          {
            todayIso,
            categories: activeCategories,
            accounts: activeAccounts,
            rules,
            existingTransactions: transactions,
          }
        );

        for (const draft of parsedDrafts) {
          collected.push({
            id: draft.id || generateUuid(),
            selected: !draft.duplicateWarning,
            title: draft.title,
            merchantName: draft.merchantName,
            amountStr: draft.amount > 0 ? String(draft.amount) : '',
            type: draft.type,
            date: draft.date,
            categoryId: draft.categoryId || activeCategories[0]?.id || '',
            categorySlug: draft.categorySlug,
            accountId: draft.accountId || defaultAccount?.id || '',
            paymentMethodType: draft.paymentMethodType,
            referenceId: draft.referenceId,
            notes: draft.notes,
            confidence: draft.confidence,
            sourceImageIndex: draft.sourceImageIndex ?? idx,
            extractionSource: 'offline_ocr',
            isMultiTransactionImage: draft.isMultiTransactionImage,
            duplicateWarning: draft.duplicateWarning,
          });
        }
      }

      return collected;
    },
    [activeAccounts, activeCategories, defaultAccount, rules, transactions]
  );

  const processImageSources = useCallback(
    async (sources: ImageInputSource[]) => {
      const slice = sources.slice(0, MAX_BATCH_IMAGES);
      if (slice.length === 0) return;

      setIsScanning(true);
      setErrorMsg(null);
      setScanModeLabel(null);
      setCommittedIds({});

      try {
        let nextRows: EditableScannedRow[] = [];

        if (capabilities.isOnline()) {
          try {
            const images: Array<{ data: string; mimeType: string; fileName?: string }> = [];
            for (let i = 0; i < slice.length; i += 1) {
              const src = slice[i];
              const ctx = ImageManipulator.manipulate(src.uri);
              if (src.width && src.width > MAX_IMAGE_WIDTH) {
                ctx.resize({ width: MAX_IMAGE_WIDTH });
              }
              const rendered = await ctx.renderAsync();
              const saved = await rendered.saveAsync({
                format: SaveFormat.JPEG,
                compress: JPEG_COMPRESS_QUALITY,
                base64: true,
              });
              if (saved.base64) {
                images.push({
                  data: saved.base64,
                  mimeType: 'image/jpeg',
                  fileName: src.fileName ?? `receipt_${i + 1}.jpg`,
                });
              }
            }

            if (images.length > 0) {
              const result = await api.scanReceipt({
                images,
                categories: activeCategories.map((c) => ({
                  id: c.id,
                  name: c.name,
                  slug: c.slug,
                })),
                recentTransactions: transactions.slice(0, 40).map((t) => ({
                  id: t.id,
                  title: t.title,
                  amount: t.amount,
                  date: t.date,
                })),
              });
              nextRows = mapGeminiItemsToRows(result.items ?? []);
              if (nextRows.length > 0) {
                setScanModeLabel(`Extracted ${nextRows.length} via Gemini AI`);
              }
            }
          } catch {
            // Fall through to on-device ML Kit OCR fallback
          }
        }

        if (nextRows.length === 0) {
          const ocrRows = await runOfflineOcrFallback(slice);
          if (ocrRows.length > 0) {
            nextRows = ocrRows;
            setScanModeLabel('Offline On-Device OCR');
          }
        }

        setRows(nextRows);
        if (nextRows.length === 0) {
          setErrorMsg(
            capabilities.isOnline()
              ? 'No valid transactions could be extracted from the selected image(s).'
              : 'Offline OCR found no readable transaction rows in the selected image(s).'
          );
        } else {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
            () => undefined
          );
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Receipt scanning failed. Try a clearer image.'
        );
      } finally {
        setIsScanning(false);
      }
    },
    [
      activeCategories,
      api,
      capabilities,
      mapGeminiItemsToRows,
      runOfflineOcrFallback,
      transactions,
    ]
  );

  useEffect(() => {
    if (!visible) {
      lastAutoProcessedKeyRef.current = null;
      return;
    }
    const uris = (initialImageUris ?? []).filter((u) => typeof u === 'string' && u.trim().length > 0);
    if (uris.length === 0) return;

    const key = uris.join('|');
    if (lastAutoProcessedKeyRef.current === key) return;
    lastAutoProcessedKeyRef.current = key;

    void processImageSources(
      uris.slice(0, MAX_BATCH_IMAGES).map((uri, idx) => ({
        uri,
        fileName: `shared_receipt_${idx + 1}.jpg`,
      }))
    );
  }, [visible, initialImageUris, processImageSources]);

  const handleCaptureCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setErrorMsg('Camera permission is required to scan paper receipts.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: false,
    });
    if (!res.canceled && res.assets[0]) {
      const asset = res.assets[0];
      await processImageSources([
        { uri: asset.uri, width: asset.width, fileName: asset.fileName ?? undefined },
      ]);
    }
  };

  const handlePickGallery = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: MAX_BATCH_IMAGES,
      quality: 0.9,
    });
    if (!res.canceled && res.assets.length > 0) {
      await processImageSources(
        res.assets.slice(0, MAX_BATCH_IMAGES).map((asset) => ({
          uri: asset.uri,
          width: asset.width,
          fileName: asset.fileName ?? undefined,
        }))
      );
    }
  };

  const updateRow = (id: string, patch: Partial<EditableScannedRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const saveSingleRow = async (row: EditableScannedRow): Promise<boolean> => {
    if (committedIds[row.id]) return false;
    const parsedAmount = Number.parseFloat(row.amountStr);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return false;

    const fallbackCat = activeCategories[0]?.id ?? 'other';
    const fallbackAcc = defaultAccount?.id ?? activeAccounts[0]?.id ?? 'default';
    const mergedTags = Array.from(
      new Set([
        ...(row.tags ?? []),
        ...(row.referenceId ? [`ref:${row.referenceId}`] : []),
      ])
    );

    await createTransaction({
      title: row.title.trim() || row.merchantName.trim() || 'Scanned Receipt',
      merchantName: row.merchantName.trim() || row.title.trim() || undefined,
      amount: Math.round(parsedAmount * 100) / 100,
      type: row.type,
      categoryId: row.categoryId || fallbackCat,
      accountId: row.accountId || fallbackAcc,
      date: row.date || getIstIsoDate(),
      notes:
        row.notes ??
        (row.referenceId ? `Ref: ${row.referenceId}` : undefined),
      tags: mergedTags.length > 0 ? mergedTags : undefined,
      needsReview: false,
    });

    setCommittedIds((prev) => ({ ...prev, [row.id]: true }));
    return true;
  };

  const selectedPendingRows = useMemo(
    () =>
      rows.filter(
        (r) =>
          !committedIds[r.id] &&
          r.selected &&
          Number.isFinite(Number.parseFloat(r.amountStr)) &&
          Number.parseFloat(r.amountStr) > 0
      ),
    [rows, committedIds]
  );

  const selectedTotal = useMemo(
    () =>
      selectedPendingRows.reduce(
        (sum, r) => sum + (Number.parseFloat(r.amountStr) || 0),
        0
      ),
    [selectedPendingRows]
  );

  const handleSaveSelected = async () => {
    if (selectedPendingRows.length === 0 || isSavingBatch) return;
    setIsSavingBatch(true);
    try {
      let savedCount = 0;
      for (const row of selectedPendingRows) {
        const ok = await saveSingleRow(row);
        if (ok) savedCount += 1;
      }
      if (savedCount > 0) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => undefined
        );
        notifier.success(`Saved ${savedCount} transaction${savedCount === 1 ? '' : 's'}.`);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to save selected transactions.'
      );
    } finally {
      setIsSavingBatch(false);
    }
  };

  const categoryEditingRow = useMemo(
    () => rows.find((r) => r.id === editingCategoryRowId) ?? null,
    [rows, editingCategoryRowId]
  );

  return (
    <>
      <ModalSheet
        visible={visible}
        onClose={onClose}
        title="Scan Receipts & Screenshots"
        subtitle="Up to 5 images · Multi-row UPI history + offline ML Kit OCR"
        maxHeightPercent="92%"
        footer={
          selectedPendingRows.length > 0 ? (
            <View style={styles.footerWrap}>
              <View style={styles.footerSummary}>
                <Text style={[styles.footerSummaryLabel, { color: tokens.mutedForeground }]}>
                  Selected total
                </Text>
                <FinanceAmount
                  value={selectedTotal}
                  style={[styles.footerSummaryAmt, { color: tokens.foreground }]}
                />
              </View>
              <Button
                label={
                  isSavingBatch
                    ? 'Saving...'
                    : `Save ${selectedPendingRows.length} Transaction${selectedPendingRows.length === 1 ? '' : 's'}`
                }
                loading={isSavingBatch}
                disabled={isSavingBatch}
                onPress={() => void handleSaveSelected()}
                fullWidth
              />
            </View>
          ) : undefined
        }
      >
        <View style={styles.captureRow}>
          <View style={styles.flex}>
            <Button
              label="Take Photo"
              onPress={() => void handleCaptureCamera()}
              disabled={isScanning}
              leftIcon={<Camera size={16} color={tokens.primaryForeground} />}
              fullWidth
            />
          </View>
          <View style={styles.flex}>
            <Button
              label="Gallery (1-5)"
              variant="secondary"
              onPress={() => void handlePickGallery()}
              disabled={isScanning}
              leftIcon={<ImageIcon size={16} color={tokens.foreground} />}
              fullWidth
            />
          </View>
        </View>

        {isScanning ? (
          <View
            style={[
              styles.loadingBox,
              { backgroundColor: tokens.background, borderColor: tokens.border },
            ]}
          >
            <ActivityIndicator size="small" color={tokens.primary} />
            <Text style={[styles.loadingText, { color: tokens.mutedForeground }]}>
              {capabilities.isOnline()
                ? 'Optimizing image(s) & extracting transactions...'
                : 'Offline mode · Running on-device ML Kit OCR...'}
            </Text>
          </View>
        ) : null}

        {scanModeLabel && rows.length > 0 ? (
          <View style={styles.modeBannerRow}>
            <View
              style={[
                styles.modePill,
                {
                  backgroundColor:
                    rows[0]?.extractionSource === 'offline_ocr'
                      ? `${tokens.warning}20`
                      : `${tokens.primary}18`,
                  borderColor:
                    rows[0]?.extractionSource === 'offline_ocr'
                      ? `${tokens.warning}60`
                      : `${tokens.primary}45`,
                },
              ]}
            >
              {rows[0]?.extractionSource === 'offline_ocr' ? (
                <Cpu size={13} color={tokens.warning} />
              ) : (
                <Sparkles size={13} color={tokens.primary} />
              )}
              <Text
                style={[
                  styles.modePillText,
                  {
                    color:
                      rows[0]?.extractionSource === 'offline_ocr'
                        ? tokens.warning
                        : tokens.primary,
                  },
                ]}
              >
                {scanModeLabel}
              </Text>
            </View>
            <Text style={[styles.rowCountMeta, { color: tokens.mutedForeground }]}>
              {rows.length} detected
            </Text>
          </View>
        ) : null}

        {errorMsg ? (
          <View style={[styles.errorBox, { borderColor: tokens.destructive }]}>
            <Text style={[styles.errorText, { color: tokens.destructive }]}>{errorMsg}</Text>
          </View>
        ) : null}

        {!isScanning && rows.length === 0 ? (
          <EmptyState
            icon={<Receipt size={26} color={tokens.primary} />}
            title="Ready to scan"
            subtitle="Snap a paper bill, pick up to 5 GPay/PhonePe/bank history screenshots, or share directly from another app."
          />
        ) : null}

        {rows.map((row) => {
          const isCommitted = Boolean(committedIds[row.id]);
          const cat = activeCategories.find((c) => c.id === row.categoryId);
          const confidencePct = formatConfidencePercent(row.confidence);

          return (
            <Card key={row.id} style={styles.draftCard}>
              <View style={styles.draftTop}>
                <Pressable
                  disabled={isCommitted}
                  onPress={() => updateRow(row.id, { selected: !row.selected })}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isCommitted || row.selected }}
                  style={[
                    styles.checkbox,
                    {
                      borderColor:
                        isCommitted || row.selected ? tokens.primary : tokens.mutedForeground,
                      backgroundColor:
                        isCommitted || row.selected ? tokens.primary : 'transparent',
                    },
                  ]}
                >
                  {isCommitted || row.selected ? (
                    <Check size={13} color={tokens.primaryForeground} strokeWidth={3} />
                  ) : null}
                </Pressable>

                <View style={styles.draftInputs}>
                  <TextInput
                    value={row.title}
                    editable={!isCommitted}
                    onChangeText={(val) => updateRow(row.id, { title: val, merchantName: val })}
                    placeholder="Merchant or title"
                    placeholderTextColor={tokens.mutedForeground}
                    style={[
                      styles.titleInput,
                      {
                        color: tokens.foreground,
                        borderColor: tokens.border,
                        backgroundColor: tokens.cardElevated,
                      },
                    ]}
                  />
                  <View style={styles.metaLine}>
                    <Text style={[styles.draftMeta, { color: tokens.mutedForeground }]}>
                      {row.date} · {row.type.toUpperCase()} · {confidencePct}%
                    </Text>
                    {row.extractionSource === 'offline_ocr' ? (
                      <View
                        style={[
                          styles.inlineSourceBadge,
                          { backgroundColor: `${tokens.warning}18` },
                        ]}
                      >
                        <Text style={[styles.inlineSourceText, { color: tokens.warning }]}>
                          Offline On-Device OCR
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                <View style={styles.amountCol}>
                  <TextInput
                    value={row.amountStr}
                    editable={!isCommitted}
                    onChangeText={(val) => updateRow(row.id, { amountStr: val })}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={tokens.mutedForeground}
                    style={[
                      styles.amountInput,
                      {
                        color: tokens.foreground,
                        borderColor: tokens.border,
                        backgroundColor: tokens.cardElevated,
                      },
                    ]}
                  />
                </View>
              </View>

              {!isCommitted ? (
                <View style={styles.editControls}>
                  <Pressable
                    onPress={() => setEditingCategoryRowId(row.id)}
                    style={[
                      styles.catChip,
                      { backgroundColor: tokens.muted, borderColor: tokens.border },
                    ]}
                  >
                    <Text
                      style={[styles.catChipText, { color: tokens.foreground }]}
                      numberOfLines={1}
                    >
                      {cat?.name ?? row.categorySlug}
                    </Text>
                    <ChevronDown size={13} color={tokens.mutedForeground} />
                  </Pressable>

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.accScroll}
                  >
                    {activeAccounts.map((acc) => {
                      const active = acc.id === row.accountId;
                      return (
                        <Pressable
                          key={acc.id}
                          onPress={() => updateRow(row.id, { accountId: acc.id })}
                          style={[
                            styles.accChip,
                            {
                              backgroundColor: active
                                ? `${tokens.primary}20`
                                : tokens.cardElevated,
                              borderColor: active ? tokens.primary : tokens.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.accChipText,
                              { color: active ? tokens.primary : tokens.mutedForeground },
                            ]}
                          >
                            {acc.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : null}

              {row.duplicateWarning ? (
                <View
                  style={[
                    styles.dupBadge,
                    { backgroundColor: 'rgba(245,158,11,0.12)', borderColor: tokens.warning },
                  ]}
                >
                  <AlertTriangle size={14} color={tokens.warning} />
                  <Text style={[styles.dupText, { color: tokens.warning }]}>
                    Possible duplicate: {row.duplicateWarning.existingTitle} (
                    <FinanceAmount value={row.duplicateWarning.amount} /> on{' '}
                    {row.duplicateWarning.date})
                  </Text>
                </View>
              ) : null}

              {isCommitted ? (
                <View style={styles.committedRow}>
                  <CheckCircle2 size={15} color={tokens.success} />
                  <Text style={[styles.committedText, { color: tokens.success }]}>
                    Added to Finance Ledger
                  </Text>
                </View>
              ) : null}
            </Card>
          );
        })}
      </ModalSheet>

      <CategoryPickerSheet
        visible={categoryEditingRow !== null}
        onClose={() => setEditingCategoryRowId(null)}
        selectedCategoryId={categoryEditingRow?.categoryId ?? ''}
        onSelectCategory={(nextCatId) => {
          if (!categoryEditingRow) return;
          const catObj = activeCategories.find((c) => c.id === nextCatId);
          updateRow(categoryEditingRow.id, {
            categoryId: nextCatId,
            categorySlug: catObj?.slug ?? categoryEditingRow.categorySlug,
          });
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  captureRow: { flexDirection: 'row', gap: SPACING.sm },
  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADII.lg,
    borderWidth: 1,
  },
  loadingText: { fontSize: 13, flex: 1 },
  modeBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.full,
    borderWidth: 1,
  },
  modePillText: { fontSize: 11, fontWeight: '700' },
  rowCountMeta: { fontSize: 12, fontWeight: '600' },
  errorBox: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    backgroundColor: 'rgba(239,68,68,0.08)',
  },
  errorText: { fontSize: 13, fontWeight: '600' },
  draftCard: { gap: SPACING.sm },
  draftTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: RADII.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  draftInputs: { flex: 1, gap: 4, minWidth: 0 },
  titleInput: {
    height: 36,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 14,
    fontWeight: '700',
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  draftMeta: { fontSize: 11 },
  inlineSourceBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADII.full,
  },
  inlineSourceText: { fontSize: 10, fontWeight: '700' },
  amountCol: { width: 88 },
  amountInput: {
    height: 36,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 8,
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  editControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.md,
    borderWidth: 1,
    maxWidth: 145,
  },
  catChipText: { fontSize: 12, fontWeight: '600' },
  accScroll: { gap: 6, alignItems: 'center' },
  accChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.full,
    borderWidth: 1,
  },
  accChipText: { fontSize: 11, fontWeight: '600' },
  dupBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
  },
  dupText: { fontSize: 12, fontWeight: '600', flex: 1 },
  committedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  committedText: { fontSize: 13, fontWeight: '700' },
  footerWrap: { gap: 8 },
  footerSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footerSummaryLabel: { fontSize: 12, fontWeight: '600' },
  footerSummaryAmt: { fontSize: 15, fontWeight: '800' },
});
