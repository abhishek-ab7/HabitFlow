import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Banknote,
  CreditCard,
  Landmark,
  Smartphone,
  TrendingUp,
  Wallet,
} from 'lucide-react-native';
import {
  computeCreditCardSummary,
  getIstIsoDate,
  type CreditCardCycleSummary,
  type CreditCardStatement,
  type FinanceAccount,
  type FinanceAccountType,
  type FinanceTransaction,
  type NetWorthSummaryResult,
} from '@habitflow/core';
import { useFinanceStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, EmptyState, ProgressBar, SectionHeader } from '../ui';
import { formatInr } from './finance-format';
import { PayCreditCardSheet } from './PayCreditCardSheet';

export interface FinanceAccountsTabProps {
  accounts: FinanceAccount[];
  transactions: FinanceTransaction[];
  creditCardStatements: CreditCardStatement[];
  netWorth: NetWorthSummaryResult;
}

function AccountTypeIcon({ type, color }: { type: FinanceAccountType; color: string }) {
  switch (type) {
    case 'bank':
      return <Landmark size={18} color={color} />;
    case 'upi':
      return <Smartphone size={18} color={color} />;
    case 'credit_card':
      return <CreditCard size={18} color={color} />;
    case 'investment':
      return <TrendingUp size={18} color={color} />;
    case 'cash':
      return <Banknote size={18} color={color} />;
    default:
      return <Wallet size={18} color={color} />;
  }
}

export function FinanceAccountsTab({
  accounts,
  transactions,
  creditCardStatements,
  netWorth,
}: FinanceAccountsTabProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const createTransaction = useFinanceStore((s) => s.createTransaction);
  const categories = useFinanceStore((s) => s.categories);
  const todayIso = getIstIsoDate();

  const [payingCard, setPayingCard] = useState<{
    account: FinanceAccount;
    summary: CreditCardCycleSummary;
  } | null>(null);
  const [sourceAccountId, setSourceAccountId] = useState<string>('');
  const [payAmount, setPayAmount] = useState('');
  const [isPaying, setIsPaying] = useState(false);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived && !a.deletedAt),
    [accounts]
  );
  const standardAccounts = useMemo(
    () => activeAccounts.filter((a) => a.type !== 'credit_card'),
    [activeAccounts]
  );

  const creditCards = useMemo(
    () =>
      activeAccounts
        .filter((a) => a.type === 'credit_card')
        .map((account) => ({
          account,
          summary: computeCreditCardSummary({
            account,
            transactions,
            persistedStatements: creditCardStatements,
            referenceDate: todayIso,
          }),
        })),
    [activeAccounts, transactions, creditCardStatements, todayIso]
  );

  const openPayModal = (card: { account: FinanceAccount; summary: CreditCardCycleSummary }) => {
    const defaultSource =
      standardAccounts.find((a) => a.type === 'bank' || a.type === 'upi')?.id ??
      standardAccounts[0]?.id ??
      '';
    setSourceAccountId(defaultSource);
    const suggested =
      card.summary.billedDueTotal > 0
        ? card.summary.billedDueTotal
        : card.summary.totalOutstanding;
    setPayAmount(suggested > 0 ? String(Math.round(suggested)) : '');
    setPayingCard(card);
  };

  const handleConfirmCardPayment = async () => {
    if (!payingCard || !sourceAccountId) return;
    const numericAmount = Number.parseFloat(payAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) return;

    setIsPaying(true);
    try {
      const fallbackCatId = categories[0]?.id ?? 'transfer';
      await createTransaction({
        title: `Credit Card Bill · ${payingCard.account.name}`,
        amount: numericAmount,
        type: 'transfer',
        categoryId: fallbackCatId,
        accountId: sourceAccountId,
        toAccountId: payingCard.account.id,
        date: todayIso,
        isCreditCardPayment: true,
        paidStatementId: payingCard.summary.currentBilledStatement?.id ?? null,
        notes: 'Paid via HabitFlow Mobile Finance Hub',
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      setPayingCard(null);
    } finally {
      setIsPaying(false);
    }
  };

  if (activeAccounts.length === 0) {
    return (
      <EmptyState
        icon={<Landmark size={26} color={tokens.primary} />}
        title="No accounts added yet"
        subtitle="Your bank, UPI, wallet, and credit card balances will appear here once synced or added."
      />
    );
  }

  return (
    <View style={styles.container}>
      <Card elevated style={styles.summaryCard}>
        <View style={styles.summaryRow}>
          <View style={styles.summaryCol}>
            <Text style={[styles.summaryLabel, { color: tokens.mutedForeground }]}>Liquid Assets</Text>
            <Text style={[styles.summaryVal, { color: tokens.success }]}>
              {formatInr(netWorth.liquidAssets)}
            </Text>
          </View>
          <View style={styles.summaryCol}>
            <Text style={[styles.summaryLabel, { color: tokens.mutedForeground }]}>Card Dues</Text>
            <Text style={[styles.summaryVal, { color: tokens.destructive }]}>
              {formatInr(netWorth.creditCardLiabilities)}
            </Text>
          </View>
          <View style={styles.summaryCol}>
            <Text style={[styles.summaryLabel, { color: tokens.mutedForeground }]}>Net Worth</Text>
            <Text style={[styles.summaryVal, { color: tokens.foreground }]}>
              {formatInr(netWorth.netWorth)}
            </Text>
          </View>
        </View>
      </Card>

      <SectionHeader
        title="Bank, UPI & Wallets"
        subtitle={`${standardAccounts.length} active account${standardAccounts.length === 1 ? '' : 's'}`}
      />
      {standardAccounts.map((acc) => (
        <Card key={acc.id} style={styles.accountCard}>
          <View style={styles.accountRow}>
            <View style={[styles.iconBox, { backgroundColor: tokens.muted }]}>
              <AccountTypeIcon type={acc.type} color={tokens.primary} />
            </View>
            <View style={styles.accountMeta}>
              <Text style={[styles.accountName, { color: tokens.foreground }]} numberOfLines={1}>
                {acc.name}
              </Text>
              <Text style={[styles.accountType, { color: tokens.mutedForeground }]}>
                {acc.type.toUpperCase()}
                {acc.isDefault ? ' · Default' : ''}
              </Text>
            </View>
            <Text style={[styles.accountBalance, { color: tokens.foreground }]}>
              {formatInr(acc.balance)}
            </Text>
          </View>
        </Card>
      ))}

      {creditCards.length > 0 ? (
        <>
          <SectionHeader title="Credit Cards" subtitle="Billing cycles & statement dues" />
          {creditCards.map(({ account, summary }) => (
            <Card key={account.id} style={styles.cardBox}>
              <View style={styles.accountRow}>
                <View style={[styles.iconBox, { backgroundColor: tokens.muted }]}>
                  <CreditCard size={18} color={tokens.warning} />
                </View>
                <View style={styles.accountMeta}>
                  <Text style={[styles.accountName, { color: tokens.foreground }]}>
                    {account.name}
                  </Text>
                  <Text style={[styles.accountType, { color: tokens.mutedForeground }]}>
                    Bill Day {account.billingDay ?? account.statementDay ?? 1} · Due{' '}
                    {summary.nextDueDate ?? `Day ${account.dueDay ?? 15}`}
                  </Text>
                </View>
                <Button
                  label="Pay Card"
                  variant="primary"
                  size="sm"
                  onPress={() => openPayModal({ account, summary })}
                />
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
          ))}
        </>
      ) : null}

      <PayCreditCardSheet
        payingCard={payingCard}
        standardAccounts={standardAccounts}
        sourceAccountId={sourceAccountId}
        onSelectSourceAccount={setSourceAccountId}
        payAmount={payAmount}
        onChangePayAmount={setPayAmount}
        isPaying={isPaying}
        onClose={() => setPayingCard(null)}
        onConfirm={() => void handleConfirmCardPayment()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  summaryCard: { paddingVertical: SPACING.md },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', gap: SPACING.sm },
  summaryCol: { flex: 1, gap: 4 },
  summaryLabel: { fontSize: 11, fontWeight: '600' },
  summaryVal: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  accountCard: { paddingVertical: SPACING.md },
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
  accountBalance: { fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  ccMetricsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: SPACING.sm },
  ccMetric: { flex: 1, gap: 2 },
  ccLabel: { fontSize: 11, fontWeight: '600' },
  ccVal: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
