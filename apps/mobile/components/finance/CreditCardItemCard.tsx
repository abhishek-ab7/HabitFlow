import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CreditCard, Pencil } from 'lucide-react-native';
import type { CreditCardCycleSummary, FinanceAccount } from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, ProgressBar } from '../ui';
import { formatInr } from './finance-format';

export function CreditCardItemCard({
  account,
  summary,
  onPayCard,
  onEditCard,
}: {
  account: FinanceAccount;
  summary: CreditCardCycleSummary;
  onPayCard: () => void;
  onEditCard: () => void;
}): React.JSX.Element {
  const { tokens } = useAppTheme();

  return (
    <Card style={styles.cardBox}>
      <View style={styles.accountRow}>
        <View style={[styles.iconBox, { backgroundColor: tokens.muted }]}>
          <CreditCard size={18} color={tokens.warning} />
        </View>
        <View style={styles.accountMeta}>
          <Text style={[styles.accountName, { color: tokens.foreground }]}>{account.name}</Text>
          <Text style={[styles.accountType, { color: tokens.mutedForeground }]}>
            Bill Day {account.billingDay ?? account.statementDay ?? 1} · Due{' '}
            {summary.nextDueDate ?? `Day ${account.dueDay ?? 15}`}
          </Text>
        </View>
        <Button label="Pay Card" variant="primary" size="sm" onPress={onPayCard} />
        <Pressable onPress={onEditCard} hitSlop={8}>
          <Pencil size={15} color={tokens.primary} />
        </Pressable>
      </View>

      <View style={styles.ccMetricsRow}>
        <View style={styles.ccMetric}>
          <Text style={[styles.ccLabel, { color: tokens.mutedForeground }]}>Billed Due</Text>
          <Text style={[styles.ccVal, { color: tokens.destructive }]}>
            {formatInr(summary.billedDueTotal)}
          </Text>
        </View>
        <View style={styles.ccMetric}>
          <Text style={[styles.ccLabel, { color: tokens.mutedForeground }]}>Unbilled</Text>
          <Text style={[styles.ccVal, { color: tokens.foreground }]}>
            {formatInr(summary.unbilledCycle.amount)}
          </Text>
        </View>
        <View style={styles.ccMetric}>
          <Text style={[styles.ccLabel, { color: tokens.mutedForeground }]}>Available</Text>
          <Text style={[styles.ccVal, { color: tokens.success }]}>
            {formatInr(summary.availableCredit)}
          </Text>
        </View>
      </View>

      <ProgressBar
        progress={summary.utilizationPercent}
        tone={
          summary.utilizationPercent >= 60
            ? 'destructive'
            : summary.utilizationPercent >= 30
              ? 'warning'
              : 'success'
        }
        height={7}
        label={`Utilization (${formatInr(summary.totalOutstanding)} / ${formatInr(summary.creditLimit)})`}
        showPercentage
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  cardBox: { gap: SPACING.md },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: RADII.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountMeta: { flex: 1, gap: 2 },
  accountName: { fontSize: 14, fontWeight: '700' },
  accountType: { fontSize: 12 },
  ccMetricsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: SPACING.sm },
  ccMetric: { flex: 1, gap: 2 },
  ccLabel: { fontSize: 11, fontWeight: '600' },
  ccVal: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
