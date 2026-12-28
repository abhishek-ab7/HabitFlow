import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  PiggyBank,
  TrendingUp,
} from 'lucide-react-native';
import type { MonthlyFinanceSummary } from '@habitflow/core';
import { SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card, ProgressBar, SectionHeader } from '../ui';
import { formatInr } from './finance-format';

export interface CreditCardOverviewStats {
  cardCount: number;
  totalOutstanding: number;
  totalLimit: number;
  utilizationPct: number;
  nearestDue: string | null;
}

export interface OverviewMetricCardsProps {
  monthlySummary: MonthlyFinanceSummary;
  cardOverview: CreditCardOverviewStats | null;
}

export function OverviewMetricCards({
  monthlySummary,
  cardOverview,
}: OverviewMetricCardsProps): React.JSX.Element {
  const { tokens } = useAppTheme();

  return (
    <>
      <View style={styles.metricGrid}>
        <Card surface="metric" domain="finance" style={styles.metricCard}>
          <View style={styles.metricHeader}>
            <ArrowDownLeft size={15} color={tokens.success} />
            <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>Income</Text>
          </View>
          <Text style={[styles.metricValue, { color: tokens.success }]}>
            {formatInr(monthlySummary.totalIncome)}
          </Text>
        </Card>

        <Card surface="metric" domain="finance" style={styles.metricCard}>
          <View style={styles.metricHeader}>
            <ArrowUpRight size={15} color={tokens.destructive} />
            <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>Expense</Text>
          </View>
          <Text style={[styles.metricValue, { color: tokens.foreground }]}>
            {formatInr(monthlySummary.totalSpent)}
          </Text>
        </Card>

        <Card surface="metric" domain="finance" style={styles.metricCard}>
          <View style={styles.metricHeader}>
            <TrendingUp size={15} color={tokens.info} />
            <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>Investment</Text>
          </View>
          <Text style={[styles.metricValue, { color: tokens.info }]}>
            {formatInr(monthlySummary.totalInvested)}
            {monthlySummary.totalIncome > 0 && monthlySummary.investmentRate !== undefined ? ' · ' + monthlySummary.investmentRate + '%' : ''}
          </Text>
        </Card>

        <Card surface="metric" domain="finance" style={styles.metricCard}>
          <View style={styles.metricHeader}>
            <PiggyBank size={15} color={tokens.primary} />
            <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>
              Total savings{monthlySummary.totalIncome > 0 ? ' · ' + monthlySummary.savingsRate + '%' : ''}
            </Text>
          </View>
          <Text
            style={[
              styles.metricValue,
              { color: monthlySummary.netSavings < 0 ? tokens.destructive : tokens.primary },
            ]}
          >
            {formatInr(monthlySummary.netSavings)}
          </Text>
          {monthlySummary.cashSavings !== undefined && (
            <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>
              Cash savings {formatInr(monthlySummary.cashSavings)}
              {monthlySummary.totalIncome > 0 ? ' · ' + monthlySummary.cashSavingsRate + '%' : ''}
            </Text>
          )}
        </Card>
      </View>

      {cardOverview ? (
        <Card surface="card" domain="finance" style={styles.sectionCard}>
          <SectionHeader
            title="Credit Card Utilization"
            subtitle={`${cardOverview.cardCount} card${cardOverview.cardCount > 1 ? 's' : ''}${cardOverview.nearestDue ? ` · Next due ${cardOverview.nearestDue}` : ''}`}
            action={<CreditCard size={18} color={tokens.warning} />}
          />
          <ProgressBar
            progress={cardOverview.utilizationPct}
            tone={
              cardOverview.utilizationPct >= 60
                ? 'destructive'
                : cardOverview.utilizationPct >= 30
                  ? 'warning'
                  : 'success'
            }
            height={8}
            label={`${formatInr(cardOverview.totalOutstanding)} / ${formatInr(cardOverview.totalLimit)}`}
            showPercentage
          />
        </Card>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  metricCard: { width: '48.5%', gap: 6 },
  metricHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metricLabel: { fontSize: 12, fontWeight: '600' },
  metricValue: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  sectionCard: { gap: SPACING.sm + 2 },
});
