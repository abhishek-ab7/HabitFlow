import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Banknote,
  ChevronRight,
  CreditCard,
  Landmark,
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
import { FinanceAmount } from './shared/FinancePrivacyContext';
import { PayCreditCardSheet } from './PayCreditCardSheet';

export interface FinanceAccountsTabProps {
  accounts: FinanceAccount[];
  transactions: FinanceTransaction[];
  creditCardStatements: CreditCardStatement[];
  netWorth: NetWorthSummaryResult;
}

const ACCOUNT_TYPE_LABELS: Record<FinanceAccountType, string> = {
  upi: 'UPI',
  bank: 'Bank',
  cash: 'Cash',
  wallet: 'Wallet',
  investment: 'Investment',
  credit_card: 'Credit Card',
};

function AccountTypeIcon({ type, color }: { type: FinanceAccountType; color: string }) {
  switch (type) {
    case 'bank':
      return <Landmark size={17} color={color} />;
    case 'upi':
      return <Smartphone size={17} color={color} />;
    case 'credit_card':
      return <CreditCard size={17} color={color} />;
    case 'investment':
      return <TrendingUp size={17} color={color} />;
    case 'cash':
      return <Banknote size={17} color={color} />;
    default:
      return <Wallet size={17} color={color} />;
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
  const activeCategoriesCount = useMemo(
    () => categories.filter((c) => !c.deletedAt).length,
    [categories]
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

  const totalBase = netWorth.totalAssets + netWorth.totalLiabilities || 1;
  const assetsPct = Math.round((netWorth.totalAssets / totalBase) * 100);

  return (
    <View style={styles.container}>
      <Card surface="hero" domain="finance" style={styles.summaryCard}>
        <View style={styles.summaryTopRow}>
          <View style={styles.netWorthCol}>
            <Text style={[styles.summaryLabel, { color: tokens.mutedForeground }]}>
              True Net Worth
            </Text>
            <FinanceAmount
              value={netWorth.netWorth}
              style={[
                styles.netWorthVal,
                { color: netWorth.netWorth < 0 ? tokens.destructive : tokens.foreground },
              ]}
            />
          </View>

          <Button
            label="Add"
            variant="primary"
            size="sm"
            leftIcon={<Plus size={14} color={tokens.primaryForeground} />}
            onPress={openNewAccount}
          />
        </View>

        <View style={styles.ratioBlock}>
          <View style={[styles.ratioTrack, { backgroundColor: `${tokens.destructive}26` }]}>
            <View
              style={[styles.ratioFill, { width: `${assetsPct}%`, backgroundColor: tokens.success }]}
            />
          </View>
          <View style={styles.ratioLabels}>
            <Text style={[styles.ratioText, { color: tokens.mutedForeground }]}>
              Assets{' '}
              <FinanceAmount
                value={netWorth.totalAssets}
                style={{ color: tokens.success, fontWeight: '700' }}
              />
            </Text>
            <Text style={[styles.ratioText, { color: tokens.mutedForeground }]}>
              Liabilities{' '}
              <FinanceAmount
                value={netWorth.totalLiabilities}
                style={{ color: tokens.destructive, fontWeight: '700' }}
              />
            </Text>
          </View>
        </View>
      </Card>

      {activeAccounts.length === 0 ? (
        <EmptyState
          icon={<Landmark size={26} color={tokens.primary} />}
          title="No accounts added yet"
          subtitle="Add your bank, credit card, UPI, cash, or investment account."
          ctaLabel="+ Add Account / Card"
          onCtaPress={openNewAccount}
        />
      ) : (
        <>
          <View style={styles.sectionBlock}>
            <SectionHeader
              title="Bank, UPI & Investments"
              subtitle={`${standardAccounts.length} active`}
            />
            {standardAccounts.length === 0 ? (
              <Card surface="card" domain="finance">
                <Text style={[styles.emptyInline, { color: tokens.mutedForeground }]}>
                  No bank, UPI, or investment accounts yet.
                </Text>
              </Card>
            ) : (
              <Card surface="card" domain="finance" style={styles.groupedCard}>
                {standardAccounts.map((acc, idx) => (
                  <Pressable
                    key={acc.id}
                    onPress={() => openEditAccount(acc)}
                    android_ripple={{ color: tokens.accent }}
                    style={[
                      styles.accountRow,
                      idx > 0
                        ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.border }
                        : null,
                    ]}
                  >
                    <View style={[styles.iconBox, { backgroundColor: tokens.muted }]}>
                      <AccountTypeIcon type={acc.type} color={tokens.primary} />
                    </View>
                    <View style={styles.accountMeta}>
                      <View style={styles.nameRow}>
                        <Text
                          style={[styles.accountName, { color: tokens.foreground }]}
                          numberOfLines={1}
                        >
                          {acc.name}
                        </Text>
                        {acc.isDefault ? (
                          <View style={[styles.defaultPill, { backgroundColor: `${tokens.primary}18` }]}>
                            <Text style={[styles.defaultText, { color: tokens.primary }]}>Default</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={[styles.accountType, { color: tokens.mutedForeground }]}>
                        {ACCOUNT_TYPE_LABELS[acc.type]}
                      </Text>
                    </View>
                    <FinanceAmount
                      value={acc.balance}
                      style={[styles.accountBalance, { color: tokens.foreground }]}
                    />
                    <ChevronRight size={15} color={tokens.mutedForeground} />
                  </Pressable>
                ))}
              </Card>
            )}
          </View>

          {creditCards.length > 0 ? (
            <View style={styles.sectionBlock}>
              <SectionHeader
                title="Credit Cards"
                subtitle={`${creditCards.length} active · Billing & dues`}
                action={
                  <Pressable onPress={openNewAccount} hitSlop={8}>
                    <Text style={[styles.addCardLink, { color: tokens.primary }]}>+ Add</Text>
                  </Pressable>
                }
              />
              {creditCards.map(({ account, summary }) => (
                <CreditCardItemCard
                  key={account.id}
                  account={account}
                  summary={summary}
                  onPayCard={() => openPayModal({ account, summary })}
                  onEditCard={() => openEditAccount(account)}
                />
              ))}
            </View>
          ) : null}
        </>
      )}

      <Card surface="card" domain="finance" style={styles.categoriesCard}>
        <Pressable
          onPress={() => setCategoriesOpen(true)}
          accessibilityRole="button"
          style={styles.categoriesRow}
        >
          <View style={styles.categoriesLeft}>
            <Tags size={16} color={tokens.mutedForeground} />
            <Text style={[styles.categoriesLabel, { color: tokens.foreground }]}>
              Categories &amp; Budgets ({activeCategoriesCount})
            </Text>
          </View>
          <ChevronRight size={16} color={tokens.mutedForeground} />
        </Pressable>
      </Card>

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
  summaryCard: { gap: SPACING.sm + 2 },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  netWorthCol: { gap: 2 },
  summaryLabel: { fontSize: 12, fontWeight: '600' },
  netWorthVal: { fontSize: 26, fontWeight: '700', letterSpacing: -0.5 },
  ratioBlock: { gap: 6 },
  ratioTrack: {
    height: 6,
    borderRadius: RADII.full,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  ratioFill: { height: '100%' },
  ratioLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  ratioText: { fontSize: 12 },
  sectionBlock: { gap: SPACING.xs + 2 },
  emptyInline: { fontSize: 13 },
  groupedCard: { paddingVertical: 4 },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 2,
    paddingVertical: 12,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountMeta: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  accountName: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  defaultPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  defaultText: { fontSize: 10, fontWeight: '600' },
  accountType: { fontSize: 12 },
  accountBalance: { fontSize: 15, fontWeight: '600' },
  addCardLink: { fontSize: 12, fontWeight: '600' },
  categoriesCard: { paddingVertical: 0 },
  categoriesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  categoriesLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  categoriesLabel: { fontSize: 14, fontWeight: '600' },
});
