import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, PermissionsAndroid, Platform, StyleSheet, Text, View } from 'react-native';
import { buildSmsImportTags, type KeyValueStorageAdapter } from '@habitflow/core';
import {
  getControllersRuntime,
  hasControllersRuntime,
  useFinanceStore,
  usePlatform,
} from '@habitflow/controllers';
import { SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, ModalSheet } from '../ui';
import {
  clearPendingCapturedEvents,
  getPendingCapturedEvents,
  isNativeSmsCaptureAvailable,
  isNotificationListenerEnabled,
  openNotificationListenerSettings,
  readBankSmsInbox,
} from '../../native-modules/android-sms-capture';
import {
  ingestRawCaptureMessages,
  markCaptureKeysCommitted,
  splitManualCaptureText,
  type RawCaptureMessage,
  type StagedCaptureDraft,
} from '../../services/sms-capture-bridge';
import { CaptureSourcePanels } from './CaptureSourcePanels';
import { SmsDraftRow } from './SmsDraftRow';

export interface SmsImportSheetProps {
  visible: boolean;
  onClose: () => void;
  initialText?: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const fallbackStore = new Map<string, string>();
const fallbackKv: KeyValueStorageAdapter = {
  getItem: (key) => fallbackStore.get(key) ?? null,
  setItem: (key, value) => {
    fallbackStore.set(key, value);
  },
  removeItem: (key) => {
    fallbackStore.delete(key);
  },
};

function resolveKvAdapter(): KeyValueStorageAdapter {
  return hasControllersRuntime() ? getControllersRuntime().kv : fallbackKv;
}

export function SmsImportSheet({
  visible,
  onClose,
  initialText,
}: SmsImportSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { notifier } = usePlatform();

  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const transactions = useFinanceStore((s) => s.transactions);
  const rules = useFinanceStore((s) => s.financeCategorizationRules);
  const createTransaction = useFinanceStore((s) => s.createTransaction);

  const [listenerEnabled, setListenerEnabled] = useState(false);
  const [manualText, setManualText] = useState('');
  const [drafts, setDrafts] = useState<StagedCaptureDraft[]>([]);
  const [scanSummary, setScanSummary] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [hasPendingQueueDrafts, setHasPendingQueueDrafts] = useState(false);

  const lastInitialTextRef = useRef<string | null>(null);

  const nativeAvailable = useMemo(() => isNativeSmsCaptureAvailable(), []);
  const selectedDrafts = useMemo(() => drafts.filter((d) => d.selected), [drafts]);

  const refreshListenerStatus = useCallback(() => {
    setListenerEnabled(isNotificationListenerEnabled());
  }, []);

  useEffect(() => {
    if (!visible) {
      lastInitialTextRef.current = null;
      return;
    }
    refreshListenerStatus();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshListenerStatus();
    });
    return () => sub.remove();
  }, [visible, refreshListenerStatus]);

  const stageMessages = useCallback(
    async (messages: RawCaptureMessage[], label: string, fromPending = false) => {
      const result = await ingestRawCaptureMessages({
        messages,
        kv: resolveKvAdapter(),
        existingTransactions: transactions,
        categories,
        accounts,
        rules,
      });

      setDrafts((prev) => {
        const existingKeys = new Set(prev.map((d) => d.dedupKey));
        const nextUnique = result.drafts.filter((d) => !existingKeys.has(d.dedupKey));
        return [...nextUnique, ...prev];
      });
      if (fromPending && result.drafts.length > 0) {
        setHasPendingQueueDrafts(true);
      }

      setScanSummary(
        `${label}: ${result.drafts.length} new · ${result.duplicateCount} duplicates · ${result.skippedOtpOrNoiseCount} OTP/ignored`
      );
      return result.drafts.length;
    },
    [transactions, categories, accounts, rules]
  );

  const parseAndStageText = useCallback(
    async (raw: string, label = 'Manual Paste') => {
      const messages = splitManualCaptureText(raw);
      if (messages.length === 0) return;
      const addedCount = await stageMessages(messages, label);
      if (addedCount > 0) {
        setManualText('');
      }
    },
    [stageMessages]
  );

  useEffect(() => {
    if (!visible) return;
    const trimmed = initialText?.trim();
    if (!trimmed) return;
    if (lastInitialTextRef.current === trimmed) return;
    lastInitialTextRef.current = trimmed;
    setManualText(trimmed);
    void parseAndStageText(trimmed, 'Shared Text');
  }, [visible, initialText, parseAndStageText]);

  const handleScanSmsInbox = useCallback(
    async (days: 30 | 90) => {
      if (Platform.OS !== 'android') {
        notifier.warning('SMS inbox scanning is Android-only.');
        return;
      }
      if (!nativeAvailable) {
        notifier.info('Native SMS module unavailable in Expo Go. Use dev/sideload APK.');
        return;
      }

      setIsScanning(true);
      try {
        const permission = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.READ_SMS,
          {
            title: 'Allow Bank SMS Scanning',
            message:
              'HabitFlow scans your SMS inbox on-device to detect bank & UPI expenses. Messages never leave your phone.',
            buttonPositive: 'Allow',
            buttonNegative: 'Cancel',
          }
        );

        if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
          notifier.warning('READ_SMS permission denied.');
          return;
        }

        const events = await readBankSmsInbox(Date.now() - days * DAY_MS);
        await stageMessages(events, `SMS (${days}d)`);
      } catch {
        notifier.error('Failed to scan Android SMS inbox.');
      } finally {
        setIsScanning(false);
      }
    },
    [nativeAvailable, notifier, stageMessages]
  );

  const handleImportPendingAlerts = useCallback(async () => {
    setIsScanning(true);
    try {
      const events = await getPendingCapturedEvents();
      if (events.length === 0) {
        setScanSummary('Pending UPI queue is empty.');
        return;
      }
      await stageMessages(events, 'UPI Alerts', true);
    } catch {
      notifier.error('Failed to load pending UPI alerts.');
    } finally {
      setIsScanning(false);
    }
  }, [notifier, stageMessages]);

  const handleParseManualText = useCallback(async () => {
    await parseAndStageText(manualText, 'Manual Paste');
  }, [manualText, parseAndStageText]);

  const handleOpenNotificationSettings = useCallback(() => {
    const opened = openNotificationListenerSettings();
    if (!opened) {
      notifier.info('Notification settings require an Android sideload build.');
    }
  }, [notifier]);

  const handleToggleDraft = useCallback((id: string) => {
    setDrafts((prev) =>
      prev.map((item) => (item.id === id ? { ...item, selected: !item.selected } : item))
    );
  }, []);

  const handleCommitSelected = useCallback(async () => {
    if (selectedDrafts.length === 0 || isCommitting) return;
    setIsCommitting(true);
    try {
      const fallbackCat = categories[0]?.id ?? '';
      const fallbackAcc = accounts.find((a) => a.isDefault)?.id ?? accounts[0]?.id ?? '';
      const committedKeys: string[] = [];

      for (const draft of selectedDrafts) {
        await createTransaction({
          title: draft.title.trim() || 'SMS Expense',
          merchantName: draft.title.trim() || undefined,
          rawMerchant: draft.rawMerchant || undefined,
          amount: draft.amount,
          type: draft.type,
          categoryId: draft.categoryId || fallbackCat,
          accountId: draft.accountId || fallbackAcc,
          date: draft.date,
          needsReview: true,
          notes: `Imported from Android ${draft.source.toUpperCase()}: ${draft.rawText.slice(0, 160)}`,
          tags: buildSmsImportTags(draft),
        });
        committedKeys.push(draft.dedupKey);
      }

      await markCaptureKeysCommitted(committedKeys, resolveKvAdapter());
      if (hasPendingQueueDrafts) {
        await clearPendingCapturedEvents();
        setHasPendingQueueDrafts(false);
      }

      const committedSet = new Set(committedKeys);
      setDrafts((prev) => prev.filter((d) => !committedSet.has(d.dedupKey)));
      notifier.success(`Imported ${committedKeys.length} transaction(s) for review.`);
      onClose();
    } catch {
      notifier.error('Failed to save selected transactions.');
    } finally {
      setIsCommitting(false);
    }
  }, [
    selectedDrafts,
    isCommitting,
    categories,
    accounts,
    createTransaction,
    hasPendingQueueDrafts,
    notifier,
    onClose,
  ]);

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Android SMS & UPI Capture"
      subtitle="100% on-device parsing · OTPs & duplicates filtered automatically"
      footer={
        <Button
          label={
            selectedDrafts.length > 0
              ? `Import Selected (${selectedDrafts.length})`
              : 'Select Drafts to Import'
          }
          onPress={() => void handleCommitSelected()}
          disabled={selectedDrafts.length === 0}
          loading={isCommitting}
          fullWidth
        />
      }
    >
      <CaptureSourcePanels
        listenerEnabled={listenerEnabled}
        isScanning={isScanning}
        manualText={manualText}
        onChangeManualText={setManualText}
        onScanInbox={(days) => void handleScanSmsInbox(days)}
        onOpenNotificationSettings={handleOpenNotificationSettings}
        onImportPendingAlerts={() => void handleImportPendingAlerts()}
        onParseManualText={() => void handleParseManualText()}
        onAutoParseManualText={(text) => void parseAndStageText(text, 'Auto-Paste')}
      />

      {scanSummary ? (
        <Text style={[styles.summaryText, { color: tokens.mutedForeground }]}>
          {scanSummary}
        </Text>
      ) : null}

      {drafts.length > 0 ? (
        <View style={styles.draftList}>
          <Text style={[styles.listHeading, { color: tokens.foreground }]}>
            Review Checklist ({selectedDrafts.length}/{drafts.length})
          </Text>
          {drafts.map((draft) => (
            <SmsDraftRow
              key={draft.id}
              draft={draft}
              categories={categories}
              onToggle={handleToggleDraft}
            />
          ))}
        </View>
      ) : null}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  summaryText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  draftList: {
    gap: SPACING.sm,
  },
  listHeading: {
    fontSize: 13,
    fontWeight: '700',
  },
});
