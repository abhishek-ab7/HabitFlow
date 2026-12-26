import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { File } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { Camera, Check, Cpu, Mic, MicOff, Send, Sparkles } from 'lucide-react-native';
import {
  generateUuid,
  getIstIsoDate,
  parseOcrTextToTransactions,
  parseOfflineExpenseText,
  type DebtRecord,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceTransaction,
  type FinanceTransactionType,
  type MonthlyCommitment,
} from '@habitflow/core';
import { useFinanceStore, usePlatform } from '@habitflow/controllers';
import { RADII } from '@habitflow/ui-tokens';
import { recognizeTextFromImage } from '../../../native-modules/android-sms-capture';
import {
  getNativeSpeechModule,
  isAndroidSpeechAvailable,
  type SpeechEventSubscription,
} from '../../../native-modules/android-sms-capture/speech';
import { useAppTheme } from '../../../theme/ThemeProvider';
import { Button } from '../../ui';
import { FinanceAmount } from '../shared/FinancePrivacyContext';
import type { ScannedDraftItem } from './tx-modal-helpers';

const MAX_IMAGE_WIDTH = 1400;
const JPEG_COMPRESS_QUALITY = 0.78;

export interface SmartCaptureApplyPayload {
  amount?: string;
  title?: string;
  type?: FinanceTransactionType;
  date?: string;
  categoryId?: string;
  accountId?: string;
  notes?: string;
  tags?: string[];
  openMoreOptions?: boolean;
}

export interface TxSmartCaptureBarProps {
  activeCategories: FinanceCategory[];
  activeAccounts: FinanceAccount[];
  commitments: MonthlyCommitment[];
  debtRecords: DebtRecord[];
  recentTransactions: FinanceTransaction[];
  onApplyParsed: (payload: SmartCaptureApplyPayload) => void;
  onBatchSaved: () => void;
}

export function TxSmartCaptureBar({
  activeCategories,
  activeAccounts,
  commitments,
  debtRecords,
  recentTransactions,
  onApplyParsed,
  onBatchSaved,
}: TxSmartCaptureBarProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { api, capabilities, notifier } = usePlatform();
  const rules = useFinanceStore((s) => s.financeCategorizationRules);
  const applyCategorizationRules = useFinanceStore((s) => s.applyCategorizationRules);
  const createTransaction = useFinanceStore((s) => s.createTransaction);

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 250);

  const [nlpInput, setNlpInput] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [isNativeListening, setIsNativeListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [isOfflineBadge, setIsOfflineBadge] = useState(false);
  const [scannedBatch, setScannedBatch] = useState<ScannedDraftItem[]>([]);
  const [isSavingBatch, setIsSavingBatch] = useState(false);

  const subsRef = useRef<SpeechEventSubscription[]>([]);
  const isListening = recorderState.isRecording || isNativeListening;

  const clearSpeechSubs = useCallback(() => {
    for (const sub of subsRef.current) sub.remove();
    subsRef.current = [];
  }, []);

  useEffect(() => () => clearSpeechSubs(), [clearSpeechSubs]);

  const applyOfflineNlpFallback = useCallback(
    (clean: string): boolean => {
      const offline = parseOfflineExpenseText(clean, {
        categories: activeCategories,
        accounts: activeAccounts,
        rules,
        existingTransactions: recentTransactions,
        commitments,
      });
      if (!offline || offline.amount <= 0) {
        return false;
      }

      const nextTitle = offline.title || clean;
      const ruleMatch = applyCategorizationRules(nextTitle);
      const mergedTags = Array.from(
        new Set(
          [
            ...(Array.isArray(offline.tags) ? offline.tags : []),
            ...(Array.isArray(ruleMatch.tags) ? ruleMatch.tags : []),
          ]
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean)
        )
      );

      onApplyParsed({
        amount: String(offline.amount),
        title: nextTitle,
        type: offline.type || 'expense',
        date: offline.date || undefined,
        categoryId: ruleMatch.categoryId || offline.categoryId || undefined,
        accountId: offline.accountId || undefined,
        tags: mergedTags.length > 0 ? mergedTags : undefined,
      });

      setIsOfflineBadge(true);
      setStatusNote('Parsed Offline (On-Device)');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined
      );
      return true;
    },
    [
      activeAccounts,
      activeCategories,
      applyCategorizationRules,
      commitments,
      onApplyParsed,
      recentTransactions,
      rules,
    ]
  );

  const runNlpParse = useCallback(
    async (rawText: string) => {
      const clean = rawText.trim();
      if (!clean) return;
      setIsParsing(true);
      setStatusNote(null);
      setIsOfflineBadge(false);
      void Haptics.selectionAsync().catch(() => undefined);

      try {
        if (!capabilities.isOnline()) {
          if (!applyOfflineNlpFallback(clean)) {
            setStatusNote('No clear amount detected in that phrase.');
          }
          return;
        }

        const res = await api.parseExpense({
          rawText: clean,
          categories: activeCategories.map((c) => ({
            id: c.id,
            name: c.name,
            slug: c.slug,
            subcategories: c.subcategories,
          })),
          accounts: activeAccounts.map((a) => ({ id: a.id, name: a.name, type: a.type })),
          commitments: commitments
            .filter((c) => c.isActive && !c.deletedAt)
            .map((c) => ({ id: c.id, title: c.title, recipientName: c.recipientName })),
          debts: debtRecords
            .filter((d) => d.status === 'active' && !d.deletedAt)
            .map((d) => ({
              id: d.id,
              personName: d.personName,
              direction: d.direction,
              remainingAmount: d.remainingAmount,
            })),
        });

        const parsed = res.data;
        if (!parsed || parsed.amount <= 0) {
          if (!applyOfflineNlpFallback(clean)) {
            setStatusNote('No clear amount detected in that phrase.');
          }
          return;
        }

        const nextTitle = parsed.title || clean;
        const ruleMatch = applyCategorizationRules(nextTitle);
        const catBySlug = activeCategories.find(
          (c) => c.slug.toLowerCase() === (parsed.categorySlug || '').toLowerCase()
        );
        const accByType = activeAccounts.find((a) => a.type === parsed.paymentMethodType);
        const mergedTags = Array.from(
          new Set([
            ...(Array.isArray(parsed.tags) ? parsed.tags : []),
            ...(Array.isArray(ruleMatch.tags) ? ruleMatch.tags : []),
          ].map((t) => t.trim().toLowerCase()).filter(Boolean))
        );

        onApplyParsed({
          amount: String(parsed.amount),
          title: nextTitle,
          type: parsed.type || 'expense',
          date: parsed.date || undefined,
          categoryId: ruleMatch.categoryId || catBySlug?.id,
          accountId: accByType?.id,
          tags: mergedTags.length > 0 ? mergedTags : undefined,
        });

        const isGemini = res.source === 'gemini';
        setIsOfflineBadge(!isGemini);
        setStatusNote(isGemini ? 'Filled via Gemini AI' : 'Parsed Offline (On-Device)');
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => undefined
        );
      } catch {
        if (!applyOfflineNlpFallback(clean)) {
          setStatusNote('Smart parse failed. Enter details manually.');
        }
      } finally {
        setIsParsing(false);
      }
    },
    [
      activeAccounts,
      activeCategories,
      api,
      applyCategorizationRules,
      applyOfflineNlpFallback,
      capabilities,
      commitments,
      debtRecords,
      onApplyParsed,
    ]
  );

  const handleToggleVoice = useCallback(async () => {
    if (isTranscribing || isParsing) return;

    if (isNativeListening) {
      getNativeSpeechModule()?.stopListening();
      setIsNativeListening(false);
      return;
    }

    if (recorderState.isRecording) {
      setIsTranscribing(true);
      setIsOfflineBadge(false);
      setStatusNote('Transcribing voice...');
      try {
        await recorder.stop();
        const uri = recorder.uri;
        if (!uri) {
          setStatusNote('No audio captured. Try again.');
          return;
        }
        const audioBase64 = await new File(uri).base64();
        if (!audioBase64) {
          setStatusNote('Recorded audio was empty.');
          return;
        }
        const response = await api.transcribeAudio({ audioBase64, mimeType: 'audio/mp4' });
        const transcript = response.transcript?.trim();
        if (!transcript) {
          setStatusNote('Could not recognize speech. Try again.');
          return;
        }
        setNlpInput(transcript);
        await runNlpParse(transcript);
      } catch {
        setStatusNote('Voice transcription failed. Type in the smart bar instead.');
      } finally {
        setIsTranscribing(false);
      }
      return;
    }

    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setStatusNote('Microphone permission denied.');
        notifier.error('Microphone permission required');
        return;
      }

      const speechMod = getNativeSpeechModule();
      if (speechMod && isAndroidSpeechAvailable()) {
        clearSpeechSubs();
        if (speechMod.addListener) {
          subsRef.current = [
            speechMod.addListener('onSpeechPartial', (p) => {
              if (p.transcript) setStatusNote(`Listening: "${p.transcript}"`);
            }),
            speechMod.addListener('onSpeechResult', (p) => {
              setIsNativeListening(false);
              clearSpeechSubs();
              const text = p.transcript?.trim();
              if (text) {
                setNlpInput(text);
                void runNlpParse(text);
              } else {
                setStatusNote('No speech recognized.');
              }
            }),
            speechMod.addListener('onSpeechError', (p) => {
              setIsNativeListening(false);
              clearSpeechSubs();
              setStatusNote(p.message || 'Voice recognition failed.');
            }),
          ];
        }
        const started = speechMod.startListening('en-IN');
        if (started) {
          setIsNativeListening(true);
          setIsOfflineBadge(false);
          setStatusNote('Listening... say e.g. "Paid 420 Swiggy dinner via UPI"');
          void Haptics.selectionAsync().catch(() => undefined);
          return;
        }
      }

      if (!capabilities.isOnline()) {
        setStatusNote('Voice transcription requires internet or Google Speech services.');
        return;
      }

      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setIsOfflineBadge(false);
      setStatusNote('Recording... tap mic to finish');
      void Haptics.selectionAsync().catch(() => undefined);
    } catch {
      setIsNativeListening(false);
      setStatusNote('Could not start voice capture.');
    }
  }, [
    api,
    capabilities,
    clearSpeechSubs,
    isNativeListening,
    isParsing,
    isTranscribing,
    notifier,
    recorder,
    recorderState.isRecording,
    runNlpParse,
  ]);

  const processReceiptAssets = useCallback(
    async (assets: ImagePicker.ImagePickerAsset[]) => {
      const slice = assets.slice(0, 5);
      if (slice.length === 0) return;
      setIsScanning(true);
      setIsOfflineBadge(false);
      setStatusNote(`Scanning ${slice.length} image${slice.length === 1 ? '' : 's'}...`);
      try {
        let mapped: ScannedDraftItem[] = [];
        let usedOfflineOcr = false;

        if (capabilities.isOnline()) {
          try {
            const images: Array<{ data: string; mimeType: string; fileName?: string }> = [];
            for (const asset of slice) {
              const ctx = ImageManipulator.manipulate(asset.uri);
              if (asset.width && asset.width > MAX_IMAGE_WIDTH) {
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
                  fileName: asset.fileName ?? 'receipt.jpg',
                });
              }
            }

            if (images.length > 0) {
              const result = await api.scanReceipt({
                images,
                categories: activeCategories.map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
                recentTransactions: recentTransactions.slice(0, 40).map((t) => ({
                  id: t.id,
                  title: t.title,
                  amount: t.amount,
                  date: t.date,
                })),
              });

              const rawItems = result.items ?? [];
              mapped = rawItems.map((item) => {
                const titleText = item.merchantName || item.title || 'Scanned Receipt';
                const ruleMatch = applyCategorizationRules(titleText);
                const catMatch = activeCategories.find(
                  (c) => c.slug.toLowerCase() === (item.categorySlug || '').toLowerCase()
                );
                const accMatch =
                  activeAccounts.find((a) => a.type === item.paymentMethodType) ??
                  activeAccounts.find((a) => a.isDefault) ??
                  activeAccounts[0];
                return {
                  id: item.id || generateUuid(),
                  selected: !item.duplicateWarning,
                  title: item.title || titleText,
                  merchantName: titleText,
                  amount: item.amount,
                  type: item.type || 'expense',
                  categoryId: ruleMatch.categoryId || catMatch?.id || activeCategories[0]?.id || '',
                  accountId: accMatch?.id || activeAccounts[0]?.id || '',
                  date: item.date || getIstIsoDate(),
                  notes: item.notes ?? (item.referenceId ? `Ref: ${item.referenceId}` : undefined),
                  tags: ruleMatch.tags?.length ? ruleMatch.tags : undefined,
                  fileName: item.fileName,
                };
              });
            }
          } catch {
            // Fall through to on-device ML Kit OCR
          }
        }

        if (mapped.length === 0) {
          const todayIso = getIstIsoDate();
          const ocrItems: ScannedDraftItem[] = [];
          for (let idx = 0; idx < slice.length; idx += 1) {
            const asset = slice[idx];
            const ocr = await recognizeTextFromImage(asset.uri);
            if (!ocr || !ocr.fullText.trim()) continue;
            const parsed = parseOcrTextToTransactions(
              {
                ...ocr,
                fileName: asset.fileName ?? `receipt_${idx + 1}.jpg`,
                sourceImageIndex: idx,
              },
              {
                todayIso,
                categories: activeCategories,
                accounts: activeAccounts,
                rules,
                existingTransactions: recentTransactions,
              }
            );
            for (const item of parsed) {
              ocrItems.push({
                id: item.id || generateUuid(),
                selected: !item.duplicateWarning,
                title: item.title,
                merchantName: item.merchantName,
                amount: item.amount,
                type: item.type,
                categoryId: item.categoryId || activeCategories[0]?.id || '',
                accountId: item.accountId || activeAccounts[0]?.id || '',
                date: item.date,
                notes: item.notes ?? (item.referenceId ? `Ref: ${item.referenceId}` : undefined),
                tags: item.referenceId ? [`ref:${item.referenceId}`] : undefined,
                fileName: item.fileName,
              });
            }
          }
          if (ocrItems.length > 0) {
            mapped = ocrItems;
            usedOfflineOcr = true;
          }
        }

        if (mapped.length === 0) {
          setStatusNote('No transactions could be extracted from the image(s).');
          return;
        }

        if (mapped.length === 1) {
          const single = mapped[0];
          onApplyParsed({
            type: single.type,
            amount: String(single.amount),
            title: single.merchantName || single.title,
            categoryId: single.categoryId,
            accountId: single.accountId,
            date: single.date,
            notes: single.notes,
            tags: single.tags,
            openMoreOptions: Boolean(single.notes),
          });
          setIsOfflineBadge(usedOfflineOcr);
          setStatusNote(
            usedOfflineOcr ? 'Offline On-Device OCR · Filled' : 'Receipt scanned and filled.'
          );
        } else {
          setScannedBatch(mapped);
          setIsOfflineBadge(usedOfflineOcr);
          setStatusNote(
            usedOfflineOcr
              ? `Offline On-Device OCR · ${mapped.length} items ready`
              : `Scanned ${mapped.length} receipts — review & save below.`
          );
        }
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => undefined
        );
      } catch (err) {
        setStatusNote(
          err instanceof Error
            ? err.message
            : 'Receipt scan failed. Try a clearer image or check connection.'
        );
      } finally {
        setIsScanning(false);
      }
    },
    [
      activeAccounts,
      activeCategories,
      api,
      applyCategorizationRules,
      capabilities,
      onApplyParsed,
      recentTransactions,
      rules,
    ]
  );

  const handleScanPress = () => {
    if (isScanning) return;
    Alert.alert('Scan Receipt', 'Choose image source', [
      {
        text: 'Take Photo',
        onPress: () => {
          void (async () => {
            const perm = await ImagePicker.requestCameraPermissionsAsync();
            if (!perm.granted) {
              setStatusNote('Camera permission is required to scan receipts.');
              return;
            }
            const res = await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              quality: 0.9,
              allowsEditing: false,
            });
            if (!res.canceled && res.assets.length > 0) {
              await processReceiptAssets(res.assets);
            }
          })();
        },
      },
      {
        text: 'From Gallery (up to 5)',
        onPress: () => {
          void (async () => {
            const res = await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsMultipleSelection: true,
              selectionLimit: 5,
              quality: 0.9,
            });
            if (!res.canceled && res.assets.length > 0) {
              await processReceiptAssets(res.assets);
            }
          })();
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleSaveBatch = async () => {
    const chosen = scannedBatch.filter((i) => i.selected && i.amount > 0);
    if (chosen.length === 0) {
      Alert.alert('Select Receipts', 'Select at least one scanned receipt to save.');
      return;
    }
    setIsSavingBatch(true);
    try {
      const fallbackCat = activeCategories[0]?.id || 'uncategorized';
      const fallbackAcc = activeAccounts[0]?.id || 'default';
      for (const item of chosen) {
        await createTransaction({
          title: item.title,
          merchantName: item.merchantName,
          amount: item.amount,
          type: item.type,
          categoryId: item.categoryId || fallbackCat,
          accountId: item.accountId || fallbackAcc,
          date: item.date,
          notes: item.notes,
          tags: item.tags,
          needsReview: true,
        });
      }
      setScannedBatch([]);
      setStatusNote(null);
      setIsOfflineBadge(false);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onBatchSaved();
    } finally {
      setIsSavingBatch(false);
    }
  };

  const selectedBatchCount = scannedBatch.filter((i) => i.selected).length;

  return (
    <View
      style={[
        styles.barCard,
        { backgroundColor: tokens.card, borderColor: tokens.border },
      ]}
    >
      <View style={styles.barRow}>
        <View style={[styles.inputWrap, { backgroundColor: tokens.muted }]}>
          <Sparkles size={14} color={tokens.primary} />
          <TextInput
            value={nlpInput}
            onChangeText={setNlpInput}
            onSubmitEditing={() => void runNlpParse(nlpInput)}
            returnKeyType="send"
            placeholder='Smart fill: "380 Swiggy lunch UPI"'
            placeholderTextColor={tokens.mutedForeground}
            accessibilityLabel="Smart natural language expense capture"
            style={[styles.input, { color: tokens.foreground }]}
          />
        </View>

        {nlpInput.trim().length > 0 ? (
          <Pressable
            disabled={isParsing}
            onPress={() => void runNlpParse(nlpInput)}
            accessibilityRole="button"
            accessibilityLabel="Parse natural language expense"
            style={[styles.sendBtn, { backgroundColor: tokens.primary }]}
          >
            {isParsing ? (
              <ActivityIndicator size="small" color={tokens.primaryForeground} />
            ) : (
              <Send size={15} color={tokens.primaryForeground} />
            )}
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => void handleToggleVoice()}
          accessibilityRole="button"
          accessibilityLabel={isListening ? 'Stop voice input' : 'Voice to expense'}
          style={[
            styles.iconBtn,
            {
              backgroundColor: isListening ? `${tokens.destructive}22` : tokens.cardElevated,
              borderColor: isListening ? tokens.destructive : tokens.border,
            },
          ]}
        >
          {isTranscribing ? (
            <ActivityIndicator size="small" color={tokens.primary} />
          ) : isListening ? (
            <MicOff size={16} color={tokens.destructive} />
          ) : (
            <Mic size={16} color={tokens.mutedForeground} />
          )}
        </Pressable>

        <Pressable
          disabled={isScanning}
          onPress={handleScanPress}
          accessibilityRole="button"
          accessibilityLabel="Scan receipt or UPI screenshot"
          style={[
            styles.iconBtn,
            { backgroundColor: tokens.cardElevated, borderColor: tokens.border },
          ]}
        >
          {isScanning ? (
            <ActivityIndicator size="small" color={tokens.primary} />
          ) : (
            <Camera size={16} color={tokens.primary} />
          )}
        </Pressable>
      </View>

      {statusNote ? (
        isOfflineBadge ? (
          <View
            style={[
              styles.offlineBadge,
              { backgroundColor: `${tokens.warning}18`, borderColor: `${tokens.warning}50` },
            ]}
          >
            <Cpu size={12} color={tokens.warning} />
            <Text style={[styles.offlineBadgeText, { color: tokens.warning }]}>{statusNote}</Text>
          </View>
        ) : (
          <Text style={[styles.statusText, { color: tokens.mutedForeground }]}>{statusNote}</Text>
        )
      ) : null}

      {scannedBatch.length > 0 ? (
        <View
          style={[
            styles.batchBox,
            {
              backgroundColor: `${tokens.primary}10`,
              borderColor: `${tokens.primary}45`,
            },
          ]}
        >
          <View style={styles.batchHeader}>
            <Text style={[styles.batchTitle, { color: tokens.foreground }]}>
              Scanned {scannedBatch.length} receipts · Review batch
            </Text>
            <Pressable onPress={() => setScannedBatch([])} hitSlop={6}>
              <Text style={[styles.discardText, { color: tokens.mutedForeground }]}>Discard</Text>
            </Pressable>
          </View>

          <View style={styles.batchList}>
            {scannedBatch.map((item) => {
              const cat = activeCategories.find((c) => c.id === item.categoryId);
              return (
                <Pressable
                  key={item.id}
                  onPress={() =>
                    setScannedBatch((prev) =>
                      prev.map((x) => (x.id === item.id ? { ...x, selected: !x.selected } : x))
                    )
                  }
                  style={[
                    styles.batchItem,
                    { backgroundColor: tokens.cardElevated, borderColor: tokens.border },
                  ]}
                >
                  <View
                    style={[
                      styles.checkbox,
                      {
                        borderColor: item.selected ? tokens.primary : tokens.border,
                        backgroundColor: item.selected ? tokens.primary : 'transparent',
                      },
                    ]}
                  >
                    {item.selected ? <Check size={11} color={tokens.primaryForeground} /> : null}
                  </View>
                  <View style={styles.batchMeta}>
                    <Text
                      style={[styles.batchItemTitle, { color: tokens.foreground }]}
                      numberOfLines={1}
                    >
                      {item.merchantName}
                    </Text>
                    <Text
                      style={[styles.batchItemSub, { color: tokens.mutedForeground }]}
                      numberOfLines={1}
                    >
                      {cat?.name || 'General'} · {item.date}
                    </Text>
                  </View>
                  <FinanceAmount
                    value={item.amount}
                    style={[styles.batchAmount, { color: tokens.foreground }]}
                  />
                </Pressable>
              );
            })}
          </View>

          <Button
            label={
              isSavingBatch
                ? 'Saving batch...'
                : `Save ${selectedBatchCount} to Review Inbox`
            }
            size="sm"
            loading={isSavingBatch}
            disabled={selectedBatchCount === 0 || isSavingBatch}
            onPress={() => void handleSaveBatch()}
            fullWidth
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  barCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 8,
    gap: 8,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inputWrap: {
    flex: 1,
    height: 38,
    borderRadius: RADII.md,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  input: {
    flex: 1,
    fontSize: 12,
    paddingVertical: 0,
  },
  sendBtn: {
    width: 36,
    height: 38,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '500',
    paddingHorizontal: 2,
  },
  offlineBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  offlineBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  batchBox: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  batchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  batchTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  discardText: {
    fontSize: 11,
    fontWeight: '600',
  },
  batchList: {
    gap: 6,
  },
  batchItem: {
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
  batchMeta: {
    flex: 1,
    minWidth: 0,
  },
  batchItemTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  batchItemSub: {
    fontSize: 10,
  },
  batchAmount: {
    fontSize: 12,
    fontWeight: '800',
  },
});
