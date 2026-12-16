import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Check, CheckSquare, ChevronRight, Square } from 'lucide-react-native';
import type { FinanceTransaction } from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { FinanceAmount } from './shared/FinancePrivacyContext';

export function ActivityTxRow({
  item,
  categoryLabel,
  accountLabel,
  bulkMode,
  isSelected,
  onPress,
  onLongPress,
  onApprove,
}: {
  item: FinanceTransaction;
  categoryLabel: string;
  accountLabel: string;
  bulkMode: boolean;
  isSelected: boolean;
  onPress: () => void;
  onLongPress: () => void;
  onApprove: () => void;
}): React.JSX.Element {
  const { tokens } = useAppTheme();

  const amountColor =
    item.type === 'income'
      ? tokens.success
      : item.type === 'investment'
        ? tokens.info
        : item.type === 'transfer'
          ? tokens.mutedForeground
          : tokens.foreground;
  const prefix = item.type === 'income' ? '+' : item.type === 'transfer' ? '⇄ ' : '-';

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      android_ripple={{ color: tokens.accent }}
      style={[
        styles.txRow,
        {
          backgroundColor: tokens.card,
          borderColor: isSelected ? tokens.primary : tokens.border,
        },
      ]}
    >
      {bulkMode ? (
        isSelected ? (
          <CheckSquare size={18} color={tokens.primary} />
        ) : (
          <Square size={18} color={tokens.mutedForeground} />
        )
      ) : null}
      <View style={styles.txInfo}>
        <View style={styles.titleRow}>
          <Text style={[styles.txTitle, { color: tokens.foreground }]} numberOfLines={1}>
            {item.merchantName || item.title}
          </Text>
          {item.splitGroupId ? (
            <View style={[styles.splitPill, { backgroundColor: tokens.muted }]}>
              <Text style={[styles.splitText, { color: tokens.primary }]}>Split</Text>
            </View>
          ) : null}
          {item.needsReview ? (
            <Pressable onPress={onApprove} style={[styles.reviewPill, { backgroundColor: tokens.warning }]}>
              <Check size={10} color="#09090B" />
              <Text style={styles.reviewText}>Approve</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={[styles.txMeta, { color: tokens.mutedForeground }]} numberOfLines={1}>
          {categoryLabel} · {accountLabel} · {item.date}
        </Text>
      </View>
      <View style={styles.trailing}>
        <FinanceAmount
          value={item.amount}
          prefix={prefix}
          style={[styles.txAmount, { color: amountColor }]}
        />
        {!bulkMode ? <ChevronRight size={14} color={tokens.mutedForeground} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    borderRadius: RADII.lg,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: SPACING.xs + 2,
    gap: SPACING.sm,
  },
  txInfo: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  txTitle: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  reviewPill: {
    borderRadius: RADII.full,
    paddingHorizontal: 7,
    paddingVertical: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  reviewText: { fontSize: 10, fontWeight: '700', color: '#09090B' },
  splitPill: {
    borderRadius: RADII.full,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  splitText: { fontSize: 10, fontWeight: '600' },
  txMeta: { fontSize: 12 },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  txAmount: { fontSize: 14, fontWeight: '600' },
});
