import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Banknote,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  Smartphone,
  Tags,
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
import { Button, Card, EmptyState, SectionHeader } from '../ui';
import { AccountFormSheet } from './AccountFormSheet';
import { CategoryManagerSheet } from './CategoryManagerSheet';
import { CreditCardItemCard } from './CreditCardItemCard';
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
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<FinanceAccount | null>(null);
  const [categoriesOpen, setCategoriesOpen] = useState(false);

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

  const openNewAccount = () => {
    setEditingAccount(null);
    setAccountSheetOpen(true);
  };

  const openEditAccount = (acc: FinanceAccount) => {
    setEditingAccount(acc);
    setAccountSheetOpen(true);
  };

  const actionToolbar = (
    <View style={styles.toolbarRow}>
      <Button
        label="Add Account / Card"
        variant="primary"
        size="sm"
        leftIcon={<Plus size={14} color={tokens.primaryForeground} />}
        onPress={openNewAccount}
      />
      <Button
        label="Categories"
        variant="secondary"
        size="sm"
        leftIcon={<Tags size={14} color={tokens.foreground} />}
        onPress={() => setCategoriesOpen(true)}
      />
    </View>
  );

  if (activeAccounts.length === 0) {
    return (
      <View style={styles.container}>
        {actionToolbar}
        <EmptyState
          icon={<Landmark size={26} color={tokens.primary} />}
          title="No accounts added yet"
          subtitle="Add your bank, credit card, UPI, cash, or investment account."
          ctaLabel="+ Add Account / Card"
          onCtaPress={openNewAccount}
        />
        <AccountFormSheet
          visible={accountSheetOpen}
          editingAccount={editingAccount}
          onClose={() => setAccountSheetOpen(false)}
        />
        <CategoryManagerSheet visible={categoriesOpen} onClose={() => setCategoriesOpen(false)} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {actionToolbar}
      <Card surface="hero" domain="finance" style={styles.summaryCard}>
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
        <Card key={acc.id} surface="card" domain="finance" onPress={() => openEditAccount(acc)} style={styles.accountCard}>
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
            <Pressable onPress={() => openEditAccount(acc)} hitSlop={8}>
              <Pencil size={15} color={tokens.primary} />
            </Pressable>
          </View>
        </Card>
      ))}

      {creditCards.length > 0 ? (
        <>
          <SectionHeader title="Credit Cards" subtitle="Billing cycles & statement dues" />
          {creditCards.map(({ account, summary }) => (
            <CreditCardItemCard
              key={account.id}
              account={account}
              summary={summary}
              onPayCard={() => openPayModal({ account, summary })}
              onEditCard={() => openEditAccount(account)}
            />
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

      <AccountFormSheet
        visible={accountSheetOpen}
        editingAccount={editingAccount}
        onClose={() => setAccountSheetOpen(false)}
      />

      <CategoryManagerSheet visible={categoriesOpen} onClose={() => setCategoriesOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  toolbarRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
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
