import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Flame, Snowflake, TrendingDown } from 'lucide-react-native';
import { buildDebtPayoffItems, runPayoffSimulation } from '@habitflow/core';
import { useFinanceStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card, Chip, EmptyState, SectionHeader } from '../ui';
import { formatInr } from './finance-format';

type PayoffStrategy = 'avalanche' | 'snowball';

const EXTRA_PRESETS = [0, 2000, 5000, 10000, 20000];

export function DebtPayoffSimulator(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const emiTrackers = useFinanceStore((s) => s.emiTrackers);
  const accounts = useFinanceStore((s) => s.accounts);
  const debtRecords = useFinanceStore((s) => s.debtRecords);

  const [strategy, setStrategy] = useState<PayoffStrategy>('avalanche');
  const [extraMonthlyText, setExtraMonthlyText] = useState('5000');

  const extraMonthly = useMemo(() => {
    const parsed = Number.parseFloat(extraMonthlyText.replace(/[^0-9.]/g, ''));
    return Number.isFinite(parsed) && parsed >= 0 ? Math.min(parsed, 500000) : 0;
  }, [extraMonthlyText]);

  const payoffItems = useMemo(
    () => buildDebtPayoffItems(emiTrackers, accounts, debtRecords),
    [emiTrackers, accounts, debtRecords]
  );

  const sim = useMemo(
    () => runPayoffSimulation(payoffItems, extraMonthly, strategy),
    [payoffItems, extraMonthly, strategy]
  );

  const altStrategy: PayoffStrategy = strategy === 'avalanche' ? 'snowball' : 'avalanche';
  const altSim = useMemo(
    () => runPayoffSimulation(payoffItems, extraMonthly, altStrategy),
    [payoffItems, extraMonthly, altStrategy]
  );

  if (payoffItems.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<TrendingDown size={24} color={tokens.success} />}
          title="Zero active debt balances"
          subtitle="You have no active EMIs, credit card dues, or borrowed friend debts to simulate."
        />
      </Card>
    );
  }

  return (
    <View style={styles.container}>
      <Card style={styles.cardGap}>
        <SectionHeader
          title="Debt Payoff Simulator"
          subtitle="Compare Avalanche (highest APR) vs Snowball (smallest balance)"
        />

        <View style={styles.chipRow}>
          <Chip
            label="Avalanche (Lowest Interest)"
            selected={strategy === 'avalanche'}
            onPress={() => setStrategy('avalanche')}
            icon={
              <Flame
                size={13}
                color={strategy === 'avalanche' ? tokens.primaryForeground : tokens.warning}
              />
            }
          />
          <Chip
            label="Snowball (Quick Wins)"
            selected={strategy === 'snowball'}
            onPress={() => setStrategy('snowball')}
            icon={
              <Snowflake
                size={13}
                color={strategy === 'snowball' ? tokens.primaryForeground : tokens.info}
              />
            }
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>
            Extra Monthly Payment (₹)
          </Text>
          <TextInput
            value={extraMonthlyText}
            onChangeText={setExtraMonthlyText}
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor={tokens.mutedForeground}
            style={[
              styles.input,
              {
                backgroundColor: tokens.background,
                borderColor: tokens.border,
                color: tokens.foreground,
              },
            ]}
          />
          <View style={styles.chipRow}>
            {EXTRA_PRESETS.map((amt) => (
              <Chip
                key={amt}
                label={amt === 0 ? '₹0' : `+₹${amt / 1000}k`}
                selected={extraMonthly === amt}
                onPress={() => setExtraMonthlyText(String(amt))}
              />
            ))}
          </View>
        </View>
      </Card>

      <Card elevated style={styles.cardGap}>
        <View style={styles.kpiRow}>
          <View style={styles.kpiBox}>
            <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>Debt-Free Date</Text>
            <Text style={[styles.kpiValue, { color: tokens.primary }]}>{sim.debtFreeLabel}</Text>
            <Text style={[styles.kpiSub, { color: tokens.mutedForeground }]}>
              {sim.accelerated.months} mo (vs {sim.baseline.months} mo)
            </Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={[styles.kpiLabel, { color: tokens.mutedForeground }]}>Interest Saved</Text>
            <Text style={[styles.kpiValue, { color: tokens.success }]}>
              {formatInr(sim.interestSaved)}
            </Text>
            <Text style={[styles.kpiSub, { color: tokens.mutedForeground }]}>
              {sim.monthsSaved} months faster
            </Text>
          </View>
        </View>

        <View style={[styles.compareBox, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
          <Text style={[styles.compareTitle, { color: tokens.foreground }]}>
            Total Debt: {formatInr(sim.totalDebt)}
          </Text>
          <Text style={[styles.compareMeta, { color: tokens.mutedForeground }]}>
            {strategy === 'avalanche' ? 'Avalanche' : 'Snowball'} est. interest:{' '}
            {formatInr(sim.accelerated.totalInterest)} ·{' '}
            {altStrategy === 'avalanche' ? 'Avalanche' : 'Snowball'}:{' '}
            {formatInr(altSim.accelerated.totalInterest)} ({altSim.accelerated.months} mo)
          </Text>
        </View>
      </Card>

      <Card style={styles.cardGap}>
        <SectionHeader
          title="Projected Payoff Order"
          subtitle={`${payoffItems.length} active liabilities`}
        />
        {sim.accelerated.order.map((name, idx) => {
          const item = payoffItems.find((p) => p.name === name);
          return (
            <View
              key={`${name}-${idx}`}
              style={[styles.orderRow, idx > 0 ? { borderTopWidth: 1, borderTopColor: tokens.border } : undefined]}
            >
              <View style={[styles.rankBadge, { backgroundColor: tokens.primary }]}>
                <Text style={[styles.rankText, { color: tokens.primaryForeground }]}>{idx + 1}</Text>
              </View>
              <View style={styles.orderBody}>
                <Text style={[styles.orderName, { color: tokens.foreground }]} numberOfLines={1}>
                  {name}
                </Text>
                {item ? (
                  <Text style={[styles.orderMeta, { color: tokens.mutedForeground }]}>
                    {formatInr(item.remainingBalance)} · {item.apr}% APR · Min {formatInr(item.monthlyPayment)}/mo
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  cardGap: { gap: SPACING.md },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  inputGroup: { gap: 8 },
  label: { fontSize: 12, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontWeight: '700',
  },
  kpiRow: { flexDirection: 'row', gap: 12 },
  kpiBox: { flex: 1, gap: 2 },
  kpiLabel: { fontSize: 11, fontWeight: '600' },
  kpiValue: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  kpiSub: { fontSize: 11 },
  compareBox: { borderWidth: 1, borderRadius: RADII.lg, padding: 10, gap: 4 },
  compareTitle: { fontSize: 13, fontWeight: '700' },
  compareMeta: { fontSize: 12, lineHeight: 17 },
  orderRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 10 },
  rankBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: { fontSize: 12, fontWeight: '800' },
  orderBody: { flex: 1, gap: 2 },
  orderName: { fontSize: 13, fontWeight: '700' },
  orderMeta: { fontSize: 11 },
});
