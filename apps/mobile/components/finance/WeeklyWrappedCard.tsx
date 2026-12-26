import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { ArrowRight, Sparkles } from 'lucide-react-native';
import {
  buildWeeklyWrappedDeck,
  getAvailableWrappedWeeks,
  getIstIsoDate,
} from '@habitflow/core';
import { useFinanceStore, useGoalStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card } from '../ui';
import { FinanceAmount } from './shared/FinancePrivacyContext';

export interface WeeklyWrappedCardProps {
  onOpen: () => void;
}

export function WeeklyWrappedCard({ onOpen }: WeeklyWrappedCardProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const todayIso = getIstIsoDate();

  const transactions = useFinanceStore((s) => s.transactions);
  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const sipPlans = useFinanceStore((s) => s.financeSipPlans);
  const budgets = useFinanceStore((s) => s.budgets);
  const goals = useGoalStore((s) => s.goals);

  const deck = useMemo(() => {
    const weeks = getAvailableWrappedWeeks(transactions, todayIso, 1);
    const currentWeek = weeks[0];
    return buildWeeklyWrappedDeck({
      weekStartIso: currentWeek.weekStartIso,
      weekEndIso: currentWeek.weekEndIso,
      transactions,
      categories,
      accounts,
      sipPlans,
      budgets,
      goals,
      todayIso,
    });
  }, [transactions, categories, accounts, sipPlans, budgets, goals, todayIso]);

  return (
    <Card
      surface="hero"
      domain="finance"
      onPress={() => {
        void Haptics.selectionAsync().catch(() => undefined);
        onOpen();
      }}
      accessibilityLabel="Open Weekly Wrapped story recap"
      style={styles.card}
    >
      <View style={styles.topRow}>
        <View style={styles.badgeRow}>
          <View style={[styles.sparkBadge, { backgroundColor: `${tokens.primary}20` }]}>
            <Sparkles size={13} color={tokens.primary} />
            <Text style={[styles.sparkLabel, { color: tokens.primary }]}>WEEKLY WRAPPED</Text>
          </View>
          <Text style={[styles.periodText, { color: tokens.mutedForeground }]}>
            {deck.periodLabel}
          </Text>
        </View>
        <View style={[styles.personaPill, { backgroundColor: tokens.muted }]}>
          <Text style={[styles.personaText, { color: tokens.foreground }]} numberOfLines={1}>
            {deck.slide5.personaBadge}
          </Text>
        </View>
      </View>

      <View style={styles.bodyRow}>
        <View style={styles.statsCol}>
          <View style={styles.spendLine}>
            <FinanceAmount
              value={deck.slide1.totalSpent}
              style={[styles.spendAmount, { color: tokens.foreground }]}
            />
            <Text style={[styles.spendSuffix, { color: tokens.mutedForeground }]}>
              spent this week
            </Text>
          </View>
          <Text style={[styles.metaLine, { color: tokens.mutedForeground }]} numberOfLines={1}>
            {deck.slide3.noSpendDaysCount} no-spend day
            {deck.slide3.noSpendDaysCount === 1 ? '' : 's'}
            {deck.slide2.topCategory ? ` · Top: ${deck.slide2.topCategory.name}` : ''}
          </Text>
        </View>

        <View style={[styles.ctaPill, { backgroundColor: tokens.primary }]}>
          <Text style={[styles.ctaText, { color: tokens.primaryForeground }]}>Recap</Text>
          <ArrowRight size={13} color={tokens.primaryForeground} />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.sm },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  sparkBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.full,
  },
  sparkLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  periodText: { fontSize: 11, fontWeight: '600' },
  personaPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.full,
    maxWidth: 130,
  },
  personaText: { fontSize: 11, fontWeight: '700' },
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  statsCol: { flex: 1, gap: 2 },
  spendLine: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' },
  spendAmount: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  spendSuffix: { fontSize: 12, fontWeight: '500' },
  metaLine: { fontSize: 12 },
  ctaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.full,
  },
  ctaText: { fontSize: 12, fontWeight: '700' },
});
