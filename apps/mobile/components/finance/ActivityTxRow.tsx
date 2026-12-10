import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Check, CheckSquare, Pencil, Square } from 'lucide-react-native';
import type { FinanceTransaction } from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { formatInr } from './finance-format';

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
            {item.title}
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
      <Text style={[styles.txAmount, { color: amountColor }]}>
        {prefix}
        {formatInr(item.amount)}
      </Text>
      {!bulkMode ? (
        <Pressable onPress={onPress} hitSlop={8}>
          <Pencil size={14} color={tokens.mutedForeground} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
    borderRadius: RADII.xl,
    borderWidth: 1,
    marginBottom: SPACING.sm,
    gap: SPACING.sm,
  },
  txInfo: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  txTitle: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
  reviewPill: {
    borderRadius: RADII.full,
    paddingHorizontal: 7,
    paddingVertical: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  reviewText: { fontSize: 10, fontWeight: '800', color: '#09090B' },
  splitPill: {
    borderRadius: RADII.full,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  splitText: { fontSize: 10, fontWeight: '700' },
  txMeta: { fontSize: 12 },
  txAmount: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
