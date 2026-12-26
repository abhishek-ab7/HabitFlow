import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import {
  BellRing,
  CheckCircle2,
  ClipboardPaste,
  Inbox,
  Settings,
  ShieldAlert,
} from 'lucide-react-native';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button } from '../ui';

export interface CaptureSourcePanelsProps {
  listenerEnabled: boolean;
  isScanning: boolean;
  manualText: string;
  onChangeManualText: (value: string) => void;
  onScanInbox: (days: 30 | 90) => void;
  onOpenNotificationSettings: () => void;
  onImportPendingAlerts: () => void;
  onParseManualText: () => void;
  onAutoParseManualText?: (text: string) => void;
}

const FINANCIAL_CUE_REGEX = /(?:\u20B9|rs\.?|inr|\d+(?:[.,]\d+)?)/i;

export function CaptureSourcePanels({
  listenerEnabled,
  isScanning,
  manualText,
  onChangeManualText,
  onScanInbox,
  onOpenNotificationSettings,
  onImportPendingAlerts,
  onParseManualText,
  onAutoParseManualText,
}: CaptureSourcePanelsProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const prevLenRef = useRef<number>(manualText.length);
  const lastAutoParsedRef = useRef<string>('');
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const handleManualTextChange = (nextVal: string) => {
    const prevLen = prevLenRef.current;
    prevLenRef.current = nextVal.length;
    onChangeManualText(nextVal);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    const trimmed = nextVal.trim();
    const looksLikePaste =
      nextVal.length - prevLen >= 10 || (prevLen === 0 && trimmed.length >= 12);
    if (
      looksLikePaste &&
      trimmed.length >= 12 &&
      FINANCIAL_CUE_REGEX.test(trimmed) &&
      lastAutoParsedRef.current !== trimmed
    ) {
      debounceTimerRef.current = setTimeout(() => {
        lastAutoParsedRef.current = trimmed;
        if (onAutoParseManualText) {
          onAutoParseManualText(nextVal);
        } else {
          onParseManualText();
        }
      }, 250);
    }
  };

  return (
    <>
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: tokens.cardElevated, borderColor: tokens.border },
        ]}
      >
        <View style={styles.sectionHeader}>
          <Inbox size={16} color={tokens.primary} />
          <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>
            Scan Android SMS Inbox
          </Text>
        </View>
        <Text style={[styles.sectionHint, { color: tokens.mutedForeground }]}>
          Reads bank & UPI alerts locally with READ_SMS permission. Duplicates are skipped automatically.
        </Text>
        <View style={styles.rowButtons}>
          <Button
            label="Last 30 Days"
            variant="secondary"
            size="sm"
            loading={isScanning}
            onPress={() => onScanInbox(30)}
            style={styles.flexBtn}
          />
          <Button
            label="Last 90 Days"
            variant="secondary"
            size="sm"
            loading={isScanning}
            onPress={() => onScanInbox(90)}
            style={styles.flexBtn}
          />
        </View>
      </View>

      <View
        style={[
          styles.sectionCard,
          { backgroundColor: tokens.cardElevated, borderColor: tokens.border },
        ]}
      >
        <View style={styles.sectionHeaderSpread}>
          <View style={styles.sectionHeader}>
            <BellRing size={16} color={tokens.primary} />
            <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>
              Real-Time UPI Notification Capture
            </Text>
          </View>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: listenerEnabled ? tokens.success : tokens.warning,
              },
            ]}
          >
            {listenerEnabled ? (
              <CheckCircle2 size={12} color={tokens.successForeground} />
            ) : (
              <ShieldAlert size={12} color={tokens.warningForeground} />
            )}
            <Text
              style={[
                styles.statusPillText,
                {
                  color: listenerEnabled
                    ? tokens.successForeground
                    : tokens.warningForeground,
                },
              ]}
            >
              {listenerEnabled ? 'Active' : 'Off'}
            </Text>
          </View>
        </View>
        <View style={styles.rowButtons}>
          <Button
            label="Open Android Notification Access"
            variant="secondary"
            size="sm"
            leftIcon={<Settings size={14} color={tokens.secondaryForeground} />}
            onPress={onOpenNotificationSettings}
            style={styles.flexBtn}
          />
        </View>
        <Button
          label="Import Pending Alerts"
          variant="ghost"
          size="sm"
          loading={isScanning}
          onPress={onImportPendingAlerts}
          fullWidth
        />
      </View>

      <View
        style={[
          styles.sectionCard,
          { backgroundColor: tokens.cardElevated, borderColor: tokens.border },
        ]}
      >
        <View style={styles.sectionHeader}>
          <ClipboardPaste size={16} color={tokens.primary} />
          <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>
            Manual Paste / Shared Text
          </Text>
        </View>
        <TextInput
          value={manualText}
          onChangeText={handleManualTextChange}
          multiline
          numberOfLines={3}
          placeholder="Paste bank SMS or UPI notification text (auto-parses on paste)..."
          placeholderTextColor={tokens.mutedForeground}
          textAlignVertical="top"
          style={[
            styles.textArea,
            {
              color: tokens.foreground,
              backgroundColor: tokens.input,
              borderColor: tokens.border,
            },
          ]}
        />
        <Button
          label="Parse Text"
          variant="secondary"
          size="sm"
          disabled={!manualText.trim()}
          onPress={onParseManualText}
          fullWidth
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  sectionCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexShrink: 1,
  },
  sectionHeaderSpread: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  sectionHint: {
    fontSize: 12,
    lineHeight: 16,
  },
  rowButtons: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  flexBtn: {
    flex: 1,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.full,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  textArea: {
    minHeight: 74,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontSize: 13,
  },
});
