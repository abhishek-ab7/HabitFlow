import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Camera,
  MessageSquareText,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from 'lucide-react-native';
import {
  computeCreditCardSummary,
  getIstIsoDate,
  type CreditCardStatement,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceTransaction,
  type MonthlyFinanceSummary,
} from '@habitflow/core';
import type { SafeToSpendSnapshot } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, ProgressBar, SectionHeader } from '../ui';
import { formatInr } from './finance-format';
import { OverviewMetricCards, type CreditCardOverviewStats } from './OverviewMetricCards';

export interface FinanceOverviewTabProps {
  selectedMonthKey: string;
  safeToSpend: SafeToSpendSnapshot;
  monthlySummary: MonthlyFinanceSummary;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  transactions: FinanceTransaction[];
  creditCardStatements: CreditCardStatement[];
  recentTransactions: FinanceTransaction[];
  onAddTransaction: () => void;
  onOpenReceiptScanner: () => void;
  onOpenSmsImport: () => void;
  onOpenAskAi: () => void;
  onOpenBudgetSheet: () => void;
  onSelectTransaction: (tx: FinanceTransaction) => void;
  onViewAllActivity: () => void;
}

export function FinanceOverviewTab({
  selectedMonthKey,
  safeToSpend,
  monthlySummary,
  accounts,
  categories,
  transactions,
  creditCardStatements,
  recentTransactions,
  onAddTransaction,
  onOpenReceiptScanner,
  onOpenSmsImport,
  onOpenAskAi,
  onOpenBudgetSheet,
  onSelectTransaction,
  onViewAllActivity,
}: FinanceOverviewTabProps): React.JSX.Element {
  const { tokens, material } = useAppTheme();
  const todayIso = getIstIsoDate();

  const budgetRatio =
    safeToSpend.monthlyBudget > 0
      ? Math.min(100, Math.round((monthlySummary.totalSpent / safeToSpend.monthlyBudget) * 100))
      : 0;
  const budgetTone =
    budgetRatio >= 95 ? 'destructive' : budgetRatio >= 75 ? 'warning' : 'success';

  const cardOverview = useMemo<CreditCardOverviewStats | null>(() => {
    const cards = accounts.filter((a) => a.type === 'credit_card' && !a.archived && !a.deletedAt);
    if (cards.length === 0) return null;
    let totalOutstanding = 0;
    let totalLimit = 0;
    let nearestDue: string | null = null;

    for (const card of cards) {
      const summary = computeCreditCardSummary({
        account: card,
        transactions,
        persistedStatements: creditCardStatements,
        referenceDate: todayIso,
      });
      totalOutstanding += summary.totalOutstanding;
      totalLimit += summary.creditLimit;
      if (summary.nextDueDate && (!nearestDue || summary.nextDueDate < nearestDue)) {
        nearestDue = summary.nextDueDate;
      }
    }

    const utilizationPct =
      totalLimit > 0 ? Math.min(100, Math.round((totalOutstanding / totalLimit) * 100)) : 0;

    return { cardCount: cards.length, totalOutstanding, totalLimit, utilizationPct, nearestDue };
  }, [accounts, transactions, creditCardStatements, todayIso]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const quickActions = [
    { label: 'Transaction', icon: Plus, onPress: onAddTransaction, primary: true },
    { label: 'Scan Receipt', icon: Camera, onPress: onOpenReceiptScanner, primary: false },
    { label: 'Auto-SMS Import', icon: MessageSquareText, onPress: onOpenSmsImport, primary: false },
    { label: 'Ask Finances AI', icon: Sparkles, onPress: onOpenAskAi, primary: false },
  ];

  return (
    <View style={styles.container}>
      <Card surface="hero" domain="finance" style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View style={styles.heroLabelRow}>
            <Wallet size={16} color={tokens.primary} />
            <Text style={[styles.heroLabel, { color: tokens.mutedForeground }]}>
              Daily Safe Spend
            </Text>
          </View>
          <Button
            label="Budget"
            variant="ghost"
            size="sm"
            leftIcon={<SlidersHorizontal size={13} color={tokens.primary} />}
            textStyle={{ color: tokens.primary }}
            onPress={onOpenBudgetSheet}
          />
        </View>

        <Text
          style={[
            styles.heroAmount,
            { color: safeToSpend.safeToSpendDaily < 0 ? tokens.destructive : tokens.foreground },
          ]}
        >
          {formatInr(safeToSpend.safeToSpendDaily)}
        </Text>

        <Text style={[styles.heroSub, { color: tokens.mutedForeground }]}>
          {safeToSpend.remainingDaysInMonth} days left in {selectedMonthKey} · Safe monthly left:{' '}
          {formatInr(safeToSpend.safeToSpendMonthly)}
        </Text>
      </Card>

      <View style={styles.quickGrid}>
        {quickActions.map((item) => {
          const Icon = item.icon;
          return (
            <Pressable
              key={item.label}
              onPress={item.onPress}
              accessibilityRole="button"
              android_ripple={{ color: tokens.accent }}
              style={({ pressed }) => [
                styles.quickPill,
                {
                  borderRadius: material.radii.button,
                  backgroundColor: item.primary ? tokens.primary : material.surfaces.card.backgroundColor,
                  borderColor: item.primary ? tokens.primary : material.surfaces.card.borderColor,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Icon
                size={15}
                color={item.primary ? tokens.primaryForeground : tokens.primary}
              />
              <Text
                style={[
                  styles.quickPillLabel,
                  { color: item.primary ? tokens.primaryForeground : tokens.foreground },
                ]}
                numberOfLines={1}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <OverviewMetricCards monthlySummary={monthlySummary} cardOverview={cardOverview} />

      <Card surface="card" domain="finance" style={styles.sectionCard}>
        <SectionHeader
          title="Monthly Budget"
          subtitle={
            safeToSpend.monthlyBudget > 0
              ? `${formatInr(monthlySummary.totalSpent)} of ${formatInr(safeToSpend.monthlyBudget)}`
              : 'No monthly target set yet'
          }
          action={
            <Button
              label={safeToSpend.monthlyBudget > 0 ? 'Edit' : 'Set Target'}
              variant="secondary"
              size="sm"
              onPress={onOpenBudgetSheet}
            />
          }
        />
        {safeToSpend.monthlyBudget > 0 ? (
          <ProgressBar
            progress={budgetRatio}
            tone={budgetTone}
            height={10}
            label="Spend Pace"
            showPercentage
          />
        ) : null}
      </Card>

      <Card surface="card" domain="finance" style={styles.sectionCard}>
        <SectionHeader
          title="Recent Activity"
          subtitle={`${recentTransactions.length} entries in ${selectedMonthKey}`}
          action={
            <Button label="See All" variant="ghost" size="sm" onPress={onViewAllActivity} />
          }
        />
        {recentTransactions.length === 0 ? (
          <Text style={[styles.emptyText, { color: tokens.mutedForeground }]}>
            No transactions logged yet for {selectedMonthKey}. Tap + Transaction or Scan Receipt.
          </Text>
        ) : (
          recentTransactions.slice(0, 5).map((tx) => (
            <Pressable
              key={tx.id}
              onPress={() => onSelectTransaction(tx)}
              android_ripple={{ color: tokens.accent }}
              style={[styles.txRow, { borderTopColor: tokens.border }]}
            >
              <View style={styles.txInfo}>
                <Text style={[styles.txTitle, { color: tokens.foreground }]} numberOfLines={1}>
                  {tx.title}
                </Text>
                <Text style={[styles.txMeta, { color: tokens.mutedForeground }]} numberOfLines={1}>
                  {categoryMap.get(tx.categoryId) ?? 'Other'} · {tx.date}
                </Text>
              </View>
              <Text
                style={[
                  styles.txAmount,
                  {
                    color:
                      tx.type === 'income'
                        ? tokens.success
                        : tx.type === 'investment'
                          ? tokens.info
                          : tokens.foreground,
                  },
                ]}
              >
                {tx.type === 'income' ? '+' : '-'}
                {formatInr(tx.amount)}
              </Text>
            </Pressable>
          ))
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  heroCard: { gap: SPACING.xs + 2 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroLabel: { fontSize: 13, fontWeight: '600' },
  heroAmount: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  heroSub: { fontSize: 12, lineHeight: 17 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  quickPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    borderRadius: RADII.full,
    borderWidth: 1,
    width: '48.5%',
  },
  quickPillLabel: { fontSize: 13, fontWeight: '700' },
  sectionCard: { gap: SPACING.sm + 2 },
  emptyText: { fontSize: 13, lineHeight: 19 },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.sm + 2,
    borderTopWidth: 1,
    gap: SPACING.sm,
  },
  txInfo: { flex: 1, gap: 2 },
  txTitle: { fontSize: 14, fontWeight: '600' },
  txMeta: { fontSize: 12 },
  txAmount: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
