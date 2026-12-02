import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CalendarClock, CheckCircle2, Landmark, Pencil } from 'lucide-react-native';
import type { EmiTracker, FinanceRecurringBill } from '@habitflow/core';
import { SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, EmptyState, ProgressBar } from '../ui';
import { formatInr } from './finance-format';

export function BillsTrackerList({
  bills,
  selectedMonthKey,
  onPayBill,
  onEditBill,
}: {
  bills: FinanceRecurringBill[];
  selectedMonthKey: string;
  onPayBill: (bill: FinanceRecurringBill) => void;
  onEditBill: (bill: FinanceRecurringBill) => void;
}): React.JSX.Element {
  const { tokens } = useAppTheme();

  if (bills.length === 0) {
    return (
      <EmptyState
        icon={<CalendarClock size={26} color={tokens.primary} />}
        title="No recurring bills"
        subtitle="Track rent, WiFi, electricity, and OTT subscriptions here."
      />
    );
  }

  return (
    <>
      {bills.map((bill) => {
        const isPaid = bill.lastPaidMonthKey === selectedMonthKey;
        return (
          <Card key={bill.id} style={styles.itemCard}>
            <View style={styles.row}>
              <View style={styles.metaCol}>
                <Text style={[styles.title, { color: tokens.foreground }]}>{bill.name}</Text>
                <Text style={[styles.sub, { color: tokens.mutedForeground }]}>
                  Due day {bill.dueDayOfMonth} · {bill.cadence}
                </Text>
              </View>
              <Text style={[styles.amount, { color: tokens.foreground }]}>
                {formatInr(bill.amount)}
              </Text>
              <Pressable onPress={() => onEditBill(bill)} hitSlop={8}>
                <Pencil size={15} color={tokens.primary} />
              </Pressable>
            </View>
            <View style={styles.actionRow}>
              {isPaid ? (
                <View style={styles.paidBadge}>
                  <CheckCircle2 size={14} color={tokens.success} />
                  <Text style={[styles.paidText, { color: tokens.success }]}>
                    Paid for {selectedMonthKey}
                  </Text>
                </View>
              ) : (
                <Button label="Mark Paid" size="sm" variant="secondary" onPress={() => onPayBill(bill)} />
              )}
            </View>
          </Card>
        );
      })}
    </>
  );
}

export function EmisTrackerList({
  emis,
  selectedMonthKey,
  onLogEmi,
  onEditEmi,
}: {
  emis: EmiTracker[];
  selectedMonthKey: string;
  onLogEmi: (emi: EmiTracker) => void;
  onEditEmi: (emi: EmiTracker) => void;
}): React.JSX.Element {
  const { tokens } = useAppTheme();

  if (emis.length === 0) {
    return (
      <EmptyState
        icon={<Landmark size={26} color={tokens.primary} />}
        title="No active EMIs"
        subtitle="Active loan EMIs and repayment progress will appear here."
      />
    );
  }

  return (
    <>
      {emis.map((emi) => {
        const pct = emi.tenureMonths > 0 ? Math.round((emi.paidMonths / emi.tenureMonths) * 100) : 0;
        const isPaid = emi.lastPaidMonthKey === selectedMonthKey;
        return (
          <Card key={emi.id} style={styles.itemCard}>
            <View style={styles.row}>
              <View style={styles.metaCol}>
                <Text style={[styles.title, { color: tokens.foreground }]}>{emi.loanName}</Text>
                <Text style={[styles.sub, { color: tokens.mutedForeground }]}>
                  {emi.lenderName} · Day {emi.billingDayOfMonth} · {emi.paidMonths}/
                  {emi.tenureMonths} paid
                </Text>
              </View>
              <Text style={[styles.amount, { color: tokens.destructive }]}>
                {formatInr(emi.emiAmount)}/mo
              </Text>
              <Pressable onPress={() => onEditEmi(emi)} hitSlop={8}>
                <Pencil size={15} color={tokens.primary} />
              </Pressable>
            </View>
            <ProgressBar progress={pct} tone="primary" height={7} showPercentage label="Tenure Paid" />
            {!isPaid ? (
              <Button label="Log EMI Payment" size="sm" variant="secondary" onPress={() => onLogEmi(emi)} />
            ) : (
              <Text style={[styles.paidText, { color: tokens.success }]}>
                Paid for {selectedMonthKey}
              </Text>
            )}
          </Card>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  itemCard: { gap: SPACING.sm + 2 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  metaCol: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 12 },
  amount: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  actionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start' },
  paidBadge: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  paidText: { fontSize: 12, fontWeight: '700' },
});
