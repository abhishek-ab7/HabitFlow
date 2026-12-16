import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CalendarDays, TrendingDown } from 'lucide-react-native';
import type { LifeOsAnalyticsSnapshot } from '@habitflow/core';
import { SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card, Chip, ProgressBar, SectionHeader } from '../ui';
import { BillCalendar } from '../finance/BillCalendar';
import { DebtPayoffSimulator } from '../finance/DebtPayoffSimulator';
import { formatInr } from '../finance/finance-format';
import { SvgDonutChart, SvgLineChart } from './SvgCharts';

export interface FinanceAnalyticsTabProps {
  snapshot: LifeOsAnalyticsSnapshot;
}

type FinanceToolView = 'charts' | 'debt' | 'bills';

export function FinanceAnalyticsTab({ snapshot }: FinanceAnalyticsTabProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { finance } = snapshot;
  const [toolView, setToolView] = useState<FinanceToolView>('charts');

  const cashflowSeries = useMemo(
    () =>
      finance.dailyCashflow.map((d) => ({
        label: d.label,
        value: d.expense,
      })),
    [finance.dailyCashflow]
  );

  const donutSlices = useMemo(
    () =>
      finance.categorySpend.slice(0, 6).map((c) => ({
        label: c.name,
        value: c.amount,
        color: c.color || tokens.primary,
      })),
    [finance.categorySpend, tokens.primary]
  );

  const safeBurnPct = useMemo(() => {
    const budget = finance.monthlySummary.monthlyBudget;
    if (budget <= 0) return 0;
    return Math.min(100, Math.round((finance.monthlySummary.totalSpent / budget) * 100));
  }, [finance.monthlySummary]);

  return (
    <View style={styles.container}>
      <View style={styles.toolBar}>
        <Chip
          label="Overview & Charts"
          selected={toolView === 'charts'}
          onPress={() => setToolView('charts')}
        />
        <Chip
          label="Debt Payoff"
          selected={toolView === 'debt'}
          onPress={() => setToolView('debt')}
          icon={
            <TrendingDown
              size={13}
              color={toolView === 'debt' ? tokens.primaryForeground : tokens.warning}
            />
          }
        />
        <Chip
          label="Bill Calendar"
          selected={toolView === 'bills'}
          onPress={() => setToolView('bills')}
          icon={
            <CalendarDays
              size={13}
              color={toolView === 'bills' ? tokens.primaryForeground : tokens.info}
            />
          }
        />
      </View>

      {toolView === 'debt' ? <DebtPayoffSimulator /> : null}
      {toolView === 'bills' ? <BillCalendar /> : null}

      {toolView === 'charts' ? (
        <>
          <Card surface="hero" domain="finance" style={styles.cardGap}>
            <View style={styles.kpiRow}>
              <View style={styles.kpiBox}>
                <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>Savings Rate</Text>
                <Text style={[styles.kpiVal, { color: tokens.success }]}>
                  {Math.round(finance.savingsRatePct)}%
                </Text>
                <Text style={[styles.kpiSub, { color: tokens.mutedForeground }]}>
                  Net {formatInr(finance.netSavings)}
                </Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>Safe-Spend / d</Text>
                <Text style={[styles.kpiVal, { color: tokens.info }]}>
                  {formatInr(finance.monthlySummary.safeToSpendDaily)}
                </Text>
                <Text style={[styles.kpiSub, { color: tokens.mutedForeground }]}>
                  Avg burn {formatInr(finance.dailyAvgBurn)}/d
                </Text>
              </View>
            </View>

            <View style={styles.kpiRow}>
              <View style={styles.kpiBox}>
                <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>Income</Text>
                <Text style={[styles.smallVal, { color: tokens.foreground }]}>
                  {formatInr(finance.totalIncome)}
                </Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>Expense</Text>
                <Text style={[styles.smallVal, { color: tokens.destructive }]}>
                  {formatInr(finance.totalExpense)}
                </Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>Invested</Text>
                <Text style={[styles.smallVal, { color: tokens.primary }]}>
                  {formatInr(finance.totalInvestment)}
                </Text>
              </View>
            </View>

            <ProgressBar
              label={`Monthly Budget Burn (${finance.monthlySummary.remainingDaysInMonth}d left)`}
              progress={safeBurnPct}
              tone={safeBurnPct > 90 ? 'destructive' : safeBurnPct > 75 ? 'warning' : 'info'}
              showPercentage
            />
          </Card>

          <Card surface="card" domain="finance" style={styles.cardGap}>
            <SectionHeader
              title="Cashflow Spend Trend"
              subtitle={`Daily spending over ${snapshot.window.label.toLowerCase()}`}
            />
            <SvgLineChart
              data={cashflowSeries}
              lineColor={tokens.info}
              formatValue={(v) => formatInr(v)}
              emptyLabel="Log transactions to plot cashflow trend"
            />
          </Card>

          <Card surface="card" domain="finance" style={styles.cardGap}>
            <SectionHeader
              title="Top Spending Categories"
              subtitle={`Needs ${formatInr(finance.needsSpend)} · Discretionary ${formatInr(finance.discretionarySpend)}`}
            />
            <SvgDonutChart
              slices={donutSlices}
              centerLabel="Spent"
              centerValue={formatInr(finance.totalExpense)}
              formatValue={(v) => formatInr(v)}
              emptyLabel="No category spend in this range"
            />
          </Card>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  toolBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cardGap: { gap: SPACING.md },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiBox: { flex: 1, gap: 2 },
  kpiLabel: { fontSize: 11, fontWeight: '600' },
  kpiVal: { fontSize: 21, fontWeight: '800', letterSpacing: -0.4 },
  smallVal: { fontSize: 15, fontWeight: '800' },
  kpiSub: { fontSize: 11 },
});
