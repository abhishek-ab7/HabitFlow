import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronRight, Plus, Wallet } from 'lucide-react-native';
import { getIstIsoDate } from '@habitflow/core';
import { useFinanceOverviewController } from '@habitflow/controllers';
import { SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, ProgressBar, SectionHeader } from '../ui';
import { AddTransactionSheet } from '../finance/AddTransactionSheet';

export interface FinanceOverviewCardProps {
  todayIso?: string;
}

function formatInr(amount: number): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  const abs = Math.abs(rounded).toLocaleString('en-IN');
  return rounded < 0 ? `-₹${abs}` : `₹${abs}`;
}

export function FinanceOverviewCard({
  todayIso = getIstIsoDate(),
}: FinanceOverviewCardProps): React.JSX.Element {
  const router = useRouter();
  const { tokens } = useAppTheme();
  const ctrl = useFinanceOverviewController(todayIso);
  const [quickTxOpen, setQuickTxOpen] = useState(false);
  const [quickTxType, setQuickTxType] = useState<'expense' | 'income'>('expense');

  const { safeToSpendDaily, totalSpent, monthlyBudget, remainingDaysInMonth } = ctrl.safeToSpend;
  const budgetRatio =
    monthlyBudget > 0 ? Math.min(100, Math.round((totalSpent / monthlyBudget) * 100)) : 0;
  const progressTone =
    budgetRatio >= 95 ? 'destructive' : budgetRatio >= 75 ? 'warning' : 'success';

  return (
    <Card surface="hero" domain="finance" style={styles.card}>
      <SectionHeader
        title="Finance Overview"
        domain="finance"
        icon={<Wallet size={17} color={tokens.primary} />}
        subtitle={`${remainingDaysInMonth}d left in ${ctrl.selectedMonthKey}`}
        action={
          <Button
            label="Open Finance"
            variant="ghost"
            size="sm"
            rightIcon={<ChevronRight size={14} color={tokens.primary} />}
            textStyle={{ color: tokens.primary }}
            onPress={() => router.push('/(tabs)/finance')}
          />
        }
      />

      <View style={styles.metricRow}>
        <View style={styles.metricCol}>
          <View style={styles.labelRow}>
            <Wallet size={14} color={tokens.primary} />
            <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>
              Safe-to-Spend Today
            </Text>
          </View>
          <Text
            style={[
              styles.metricValue,
              {
                color: safeToSpendDaily < 0 ? tokens.destructive : tokens.foreground,
              },
            ]}
          >
            {formatInr(safeToSpendDaily)}
          </Text>
        </View>

        <View style={styles.metricColRight}>
          <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>
            Spent / Budget
          </Text>
          <Text style={[styles.subMetric, { color: tokens.foreground }]}>
            {formatInr(totalSpent)}
            {monthlyBudget > 0 ? ` / ${formatInr(monthlyBudget)}` : ''}
          </Text>
        </View>
      </View>

      {monthlyBudget > 0 ? (
        <ProgressBar
          progress={budgetRatio}
          tone={progressTone}
          height={8}
          label="Monthly Budget Used"
          showPercentage
          accessibilityLabel={`Monthly budget used ${budgetRatio} percent`}
        />
      ) : (
        <Text style={[styles.hint, { color: tokens.mutedForeground }]}>
          Set a monthly budget in Finance to unlock spend pacing.
        </Text>
      )}

      <View style={styles.quickRow}>
        <Button
          label="Expense"
          variant="primary"
          size="sm"
          leftIcon={<Plus size={14} color={tokens.primaryForeground} />}
          onPress={() => {
            setQuickTxType('expense');
            setQuickTxOpen(true);
          }}
        />
        <Button
          label="Income"
          variant="secondary"
          size="sm"
          leftIcon={<Plus size={14} color={tokens.foreground} />}
          onPress={() => {
            setQuickTxType('income');
            setQuickTxOpen(true);
          }}
        />
      </View>

      <AddTransactionSheet
        visible={quickTxOpen}
        defaultType={quickTxType}
        onClose={() => setQuickTxOpen(false)}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.md,
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  metricCol: {
    flex: 1,
    gap: 4,
  },
  metricColRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  subMetric: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  hint: {
    fontSize: 12,
    lineHeight: 17,
  },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
});
