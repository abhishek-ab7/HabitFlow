import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import type { FinanceAccountType, FinanceCategory } from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import type { StagedCaptureDraft } from '../../services/sms-capture-bridge';

const PAYMENT_METHOD_LABELS: Record<FinanceAccountType, string> = {
  upi: 'UPI',
  credit_card: 'Credit Card',
  bank: 'Bank',
  wallet: 'Wallet',
  cash: 'Cash',
  investment: 'Investment',
};

function formatInrAmount(amount: number): string {
  const fixed = Number.isInteger(amount) ? amount.toString() : amount.toFixed(2);
  return `₹${Number(fixed).toLocaleString('en-IN')}`;
}

function resolveCategoryLabel(
  draft: StagedCaptureDraft,
  categories: FinanceCategory[]
): string {
  const matched = categories.find(
    (c) => c.id === draft.categoryId || c.slug === draft.categorySlug
  );
  if (matched) return matched.name;
  return draft.categorySlug
    .split('-')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
    .join(' ');
}

export interface SmsDraftRowProps {
  draft: StagedCaptureDraft;
  categories: FinanceCategory[];
  onToggle: (id: string) => void;
}

export function SmsDraftRow({
  draft,
  categories,
  onToggle,
}: SmsDraftRowProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const isIncome = draft.type === 'income';
  const methodLabel = PAYMENT_METHOD_LABELS[draft.paymentMethodType] ?? 'UPI';
  const categoryLabel = resolveCategoryLabel(draft, categories);

  return (
    <Pressable
      onPress={() => onToggle(draft.id)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: draft.selected }}
      android_ripple={{ color: tokens.accent }}
      style={[
        styles.row,
        {
          backgroundColor: draft.selected ? tokens.cardElevated : tokens.card,
          borderColor: draft.selected ? tokens.primary : tokens.border,
        },
      ]}
    >
      <View
        style={[
          styles.checkbox,
          {
            backgroundColor: draft.selected ? tokens.primary : 'transparent',
            borderColor: draft.selected ? tokens.primary : tokens.mutedForeground,
          },
        ]}
      >
        {draft.selected ? <Check size={13} color={tokens.primaryForeground} strokeWidth={3} /> : null}
      </View>

      <View style={styles.body}>
        <View style={styles.topLine}>
          <Text style={[styles.title, { color: tokens.foreground }]} numberOfLines={1}>
            {draft.title}
          </Text>
          <Text
            style={[
              styles.amount,
              { color: isIncome ? tokens.success : tokens.foreground },
            ]}
          >
            {isIncome ? '+' : '-'}
            {formatInrAmount(draft.amount)}
          </Text>
        </View>

        <View style={styles.metaLine}>
          <View style={[styles.badge, { backgroundColor: tokens.muted }]}>
            <Text style={[styles.badgeText, { color: tokens.mutedForeground }]}>
              {methodLabel}
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: tokens.secondary }]}>
            <Text
              style={[styles.badgeText, { color: tokens.secondaryForeground }]}
              numberOfLines={1}
            >
              {categoryLabel}
            </Text>
          </View>
          <Text style={[styles.dateText, { color: tokens.mutedForeground }]}>
            {draft.date}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADII.lg,
    borderWidth: 1,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: RADII.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    gap: 6,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  title: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
  },
  amount: {
    fontSize: 14,
    fontWeight: '800',
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADII.full,
    maxWidth: 140,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  dateText: {
    fontSize: 11,
    marginLeft: 'auto',
  },
});
