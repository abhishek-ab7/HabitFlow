import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowDownRight, ArrowUpRight, Landmark, Wallet } from 'lucide-react-native';
import { useFinanceOverviewController } from '@habitflow/controllers';
import { useAppTheme } from '../../theme/ThemeProvider';

export default function FinanceTabScreen(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const finance = useFinanceOverviewController();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: tokens.foreground }]}>Finance</Text>
        <Text style={[styles.subtitle, { color: tokens.mutedForeground }]}>
          Month {finance.selectedMonthKey} · {finance.accounts.length} accounts tracked
        </Text>

        <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <View style={styles.rowHeader}>
            <Wallet size={18} color={tokens.primary} />
            <Text style={[styles.cardTitle, { color: tokens.foreground }]}>Safe-to-Spend Daily</Text>
          </View>
          <Text style={[styles.bigVal, { color: tokens.foreground }]}>
            ₹{Math.round(finance.safeToSpend.safeToSpendDaily).toLocaleString()}
          </Text>
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            Monthly budget: ₹{Math.round(finance.safeToSpend.monthlyBudget).toLocaleString()} · Spent: ₹
            {Math.round(finance.monthlySummary.totalSpent).toLocaleString()}
          </Text>
        </View>

        <View style={styles.splitRow}>
          <View style={[styles.halfCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
            <ArrowDownRight size={18} color={tokens.success} />
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>Income</Text>
            <Text style={[styles.metric, { color: tokens.foreground }]}>
              ₹{Math.round(finance.monthlySummary.totalIncome).toLocaleString()}
            </Text>
          </View>
          <View style={[styles.halfCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
            <ArrowUpRight size={18} color={tokens.destructive} />
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>Spent</Text>
            <Text style={[styles.metric, { color: tokens.foreground }]}>
              ₹{Math.round(finance.monthlySummary.totalSpent).toLocaleString()}
            </Text>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <View style={styles.rowHeader}>
            <Landmark size={18} color={tokens.info} />
            <Text style={[styles.cardTitle, { color: tokens.foreground }]}>
              Recent Transactions ({finance.recentTransactions.length})
            </Text>
          </View>
          {finance.recentTransactions.length === 0 ? (
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
              No transactions recorded for {finance.selectedMonthKey} yet.
            </Text>
          ) : (
            finance.recentTransactions.slice(0, 8).map((tx) => (
              <View key={tx.id} style={[styles.txRow, { borderTopColor: tokens.border }]}>
                <View style={styles.txInfo}>
                  <Text style={[styles.txTitle, { color: tokens.foreground }]} numberOfLines={1}>
                    {tx.title}
                  </Text>
                  <Text style={[styles.meta, { color: tokens.mutedForeground }]}>{tx.date}</Text>
                </View>
                <Text
                  style={[
                    styles.txAmount,
                    { color: tx.type === 'income' ? tokens.success : tokens.foreground },
                  ]}
                >
                  {tx.type === 'income' ? '+' : '-'}₹{Math.round(tx.amount).toLocaleString()}
                </Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: { fontSize: 13 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 8 },
  rowHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: '700' },
  bigVal: { fontSize: 24, fontWeight: '800' },
  metric: { fontSize: 19, fontWeight: '800' },
  meta: { fontSize: 12 },
  splitRow: { flexDirection: 'row', gap: 12 },
  halfCard: { flex: 1, borderRadius: 16, borderWidth: 1, padding: 14, gap: 4 },
  txRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 9,
    borderTopWidth: 1,
    gap: 8,
  },
  txInfo: { flex: 1, gap: 2 },
  txTitle: { fontSize: 13, fontWeight: '600' },
  txAmount: { fontSize: 13, fontWeight: '700' },
});
