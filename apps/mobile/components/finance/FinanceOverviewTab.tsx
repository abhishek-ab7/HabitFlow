import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  CreditCard,
  Landmark,
  Smartphone,
  TrendingUp,
  Wallet,
} from 'lucide-react-native';
import {
  computeCreditCardSummary,
  getIstIsoDate,
  type CreditCardStatement,
  type FinanceAccount,
  type FinanceAccountType,
  type FinanceCategory,
  type FinanceTransaction,
  type FinancialObligationItem,
  type Goal,
  type MonthlyFinanceSummary,
  type NetWorthSummaryResult,
} from '@habitflow/core';
import type { SafeToSpendSnapshot } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card, ProgressBar, SectionHeader } from '../ui';
import { QuickCaptureStrip } from './QuickCaptureStrip';
import { SavingsGoalsSection } from './SavingsGoalsSection';
import { BalanceSparklineSvg } from './shared/BalanceSparklineSvg';
import { buildMobileLiquidBalanceSeries } from './shared/balance-sparkline';
import { FinanceAmount } from './shared/FinancePrivacyContext';

export interface FinanceOverviewTabProps {
  selectedMonthKey: string;
  safeToSpend: SafeToSpendSnapshot;
  monthlySummary: MonthlyFinanceSummary;
  netWorth: NetWorthSummaryResult;
  upcomingObligations: FinancialObligationItem[];
  needsReviewCount: number;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  transactions: FinanceTransaction[];
  creditCardStatements: CreditCardStatement[];
  recentTransactions: FinanceTransaction[];
  onAddTransaction: () => void;
  onOpenBudgetSheet: () => void;
  onSelectTransaction: (tx: FinanceTransaction) => void;
  onViewAllActivity: () => void;
  onOpenAccountsTab: () => void;
  onOpenBillsTab: () => void;
  onReviewPending: () => void;
  onOpenScanReceipt?: () => void;
  onOpenSavingsTab?: () => void;
  onOpenAddSavingsGoal?: () => void;
  onEditSavingsGoal?: (goal: Goal) => void;
  onDepositSavingsGoal?: (goal: Goal) => void;
  onWithdrawSavingsGoal?: (goal: Goal) => void;
}

const ACCOUNT_TYPE_LABELS: Record<FinanceAccountType, string> = {
  upi: 'UPI',
  bank: 'Bank',
  cash: 'Cash',
  wallet: 'Wallet',
  investment: 'Investment',
  credit_card: 'Credit Card',
};

function AccountMiniIcon({ type, color }: { type: FinanceAccountType; color: string }) {
  switch (type) {
    case 'bank':
      return <Landmark size={15} color={color} />;
    case 'upi':
      return <Smartphone size={15} color={color} />;
    case 'credit_card':
      return <CreditCard size={15} color={color} />;
    case 'investment':
      return <TrendingUp size={15} color={color} />;
    case 'cash':
      return <Banknote size={15} color={color} />;
    default:
      return <Wallet size={15} color={color} />;
  }
}

function formatDueText(item: FinancialObligationItem): { text: string; tone: 'danger' | 'warn' | 'muted' } {
  if (item.isOverdue) {
    return { text: `${Math.abs(item.daysUntilDue)}d overdue`, tone: 'danger' };
  }
  if (item.daysUntilDue === 0) {
    return { text: 'Due today', tone: 'warn' };
  }
  if (item.daysUntilDue <= 3) {
    return { text: `In ${item.daysUntilDue}d`, tone: 'warn' };
  }
  return { text: `In ${item.daysUntilDue}d`, tone: 'muted' };
}

export function FinanceOverviewTab({
  selectedMonthKey,
  safeToSpend,
  monthlySummary,
  netWorth,
  upcomingObligations,
  needsReviewCount,
  accounts,
  categories,
  transactions,
  creditCardStatements,
  recentTransactions,
  onAddTransaction,
  onOpenBudgetSheet,
  onSelectTransaction,
  onViewAllActivity,
  onOpenAccountsTab,
  onOpenBillsTab,
  onReviewPending,
  onOpenScanReceipt,
  onOpenSavingsTab,
  onOpenAddSavingsGoal,
  onEditSavingsGoal,
  onDepositSavingsGoal,
  onWithdrawSavingsGoal,
}: FinanceOverviewTabProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const [heroMode, setHeroMode] = useState<'liquid' | 'net_worth'>('liquid');
  const [showWhyAmount, setShowWhyAmount] = useState(false);
  const todayIso = getIstIsoDate();

  const liquidSeries = useMemo(
    () => buildMobileLiquidBalanceSeries(netWorth.liquidAssets, transactions, accounts, 30, todayIso),
    [netWorth.liquidAssets, transactions, accounts, todayIso]
  );

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived && !a.deletedAt),
    [accounts]
  );

  const cardOutstandingMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const acc of activeAccounts) {
      if (acc.type === 'credit_card') {
        const summary = computeCreditCardSummary({
          account: acc,
          transactions,
          persistedStatements: creditCardStatements,
          referenceDate: todayIso,
        });
        map.set(acc.id, summary.totalOutstanding);
      }
    }
    return map;
  }, [activeAccounts, transactions, creditCardStatements, todayIso]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const hasBudget = safeToSpend.monthlyBudget > 0;
  const budgetRatio = hasBudget
    ? Math.min(100, Math.round((monthlySummary.totalSpent / safeToSpend.monthlyBudget) * 100))
    : 0;
  const budgetTone =
    budgetRatio >= 100 ? 'destructive' : budgetRatio >= 80 ? 'warning' : 'success';

  const assetsPlusLiabilities = netWorth.totalAssets + netWorth.totalLiabilities || 1;
  const assetsPct = Math.round((netWorth.totalAssets / assetsPlusLiabilities) * 100);
  const upcomingTotal = useMemo(
    () => upcomingObligations.reduce((sum, item) => sum + item.amount, 0),
    [upcomingObligations]
  );

  const isLiquid = heroMode === 'liquid';
  const heroValue = isLiquid ? netWorth.liquidAssets : netWorth.netWorth;

  return (
    <View style={styles.container}>
      {needsReviewCount > 0 ? (
        <Pressable
          onPress={onReviewPending}
          accessibilityRole="button"
          style={[
            styles.noticeBanner,
            { backgroundColor: `${tokens.warning}14`, borderColor: `${tokens.warning}40` },
          ]}
        >
          <View style={styles.noticeLeft}>
            <AlertCircle size={15} color={tokens.warning} />
            <Text style={[styles.noticeText, { color: tokens.foreground }]} numberOfLines={1}>
              {needsReviewCount} transaction{needsReviewCount === 1 ? '' : 's'} awaiting review
            </Text>
          </View>
          <View style={styles.linkRow}>
            <Text style={[styles.noticeLink, { color: tokens.warning }]}>Review</Text>
            <ArrowRight size={13} color={tokens.warning} />
          </View>
        </Pressable>
      ) : null}

      {/* Quick Capture Strip */}
      <QuickCaptureStrip
        onOpenScanReceipt={onOpenScanReceipt ?? (() => {})}
        onOpenAddTransaction={onAddTransaction}
      />

      {/* 1. Balance Hero */}
      <Card surface="hero" domain="finance" style={styles.card}>
        <View style={styles.heroHeaderRow}>
          <Text style={[styles.heroLabel, { color: tokens.mutedForeground }]}>
            {isLiquid ? 'Liquid Cash Balance' : 'Total Net Worth'}
          </Text>
          <View style={[styles.modeSwitch, { backgroundColor: tokens.muted }]}>
            <Pressable
              onPress={() => setHeroMode('liquid')}
              style={[
                styles.modeBtn,
                isLiquid ? { backgroundColor: tokens.card } : null,
              ]}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  { color: isLiquid ? tokens.foreground : tokens.mutedForeground },
                ]}
              >
                Liquid
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setHeroMode('net_worth')}
              style={[
                styles.modeBtn,
                !isLiquid ? { backgroundColor: tokens.card } : null,
              ]}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  { color: !isLiquid ? tokens.foreground : tokens.mutedForeground },
                ]}
              >
                Net Worth
              </Text>
            </Pressable>
          </View>
        </View>

        <FinanceAmount
          value={heroValue}
          style={[
            styles.heroAmount,
            { color: heroValue < 0 ? tokens.destructive : tokens.foreground },
          ]}
        />

        <View style={styles.deltaRow}>
          <View style={styles.deltaItem}>
            <ArrowUpRight size={14} color={tokens.success} />
            <FinanceAmount
              value={monthlySummary.totalIncome}
              style={[styles.deltaValue, { color: tokens.success }]}
            />
            <Text style={[styles.deltaSuffix, { color: tokens.mutedForeground }]}>in</Text>
          </View>
          <View style={styles.deltaItem}>
            <ArrowDownRight size={14} color={tokens.destructive} />
            <FinanceAmount
              value={monthlySummary.totalSpent}
              style={[styles.deltaValue, { color: tokens.foreground }]}
            />
            <Text style={[styles.deltaSuffix, { color: tokens.mutedForeground }]}>out</Text>
          </View>
        </View>

        {isLiquid ? (
          <View style={styles.sparkWrap}>
            <BalanceSparklineSvg points={liquidSeries} height={84} />
          </View>
        ) : (
          <View style={styles.netWorthBarWrap}>
            <View style={[styles.ratioTrack, { backgroundColor: `${tokens.destructive}30` }]}>
              <View
                style={[
                  styles.ratioFill,
                  { width: `${assetsPct}%`, backgroundColor: tokens.success },
                ]}
              />
            </View>
            <View style={styles.ratioLabels}>
              <Text style={[styles.ratioCaption, { color: tokens.mutedForeground }]}>
                Assets{' '}
                <FinanceAmount
                  value={netWorth.totalAssets}
                  style={{ color: tokens.success, fontWeight: '700' }}
                />
              </Text>
              <Text style={[styles.ratioCaption, { color: tokens.mutedForeground }]}>
                Liabilities{' '}
                <FinanceAmount
                  value={netWorth.totalLiabilities}
                  style={{ color: tokens.destructive, fontWeight: '700' }}
                />
              </Text>
            </View>
          </View>
        )}
      </Card>

      {/* Savings Goals Progress */}
      <SavingsGoalsSection
        variant="overview"
        onAddGoal={onOpenAddSavingsGoal ?? onOpenBillsTab}
        onEditGoal={onEditSavingsGoal ?? (() => onOpenSavingsTab?.() ?? onOpenBillsTab())}
        onDeposit={onDepositSavingsGoal ?? (() => onOpenSavingsTab?.() ?? onOpenBillsTab())}
        onWithdraw={onWithdrawSavingsGoal ?? (() => onOpenSavingsTab?.() ?? onOpenBillsTab())}
        onOpenSavingsTab={onOpenSavingsTab ?? onOpenBillsTab}
      />

      {/* 2. Top Accounts */}
      <Card surface="card" domain="finance" style={styles.card}>
        <SectionHeader
          title="Accounts"
          subtitle={activeAccounts.length > 0 ? `${activeAccounts.length} active` : undefined}
          action={
            <Pressable onPress={onOpenAccountsTab} hitSlop={8} style={styles.linkRow}>
              <Text style={[styles.actionLink, { color: tokens.mutedForeground }]}>View all</Text>
              <ArrowRight size={13} color={tokens.mutedForeground} />
            </Pressable>
          }
        />

        {activeAccounts.length === 0 ? (
          <Pressable onPress={onOpenAccountsTab} style={styles.emptyBlock}>
            <Text style={[styles.emptyText, { color: tokens.mutedForeground }]}>
              No accounts added yet.{' '}
              <Text style={{ color: tokens.primary, fontWeight: '600' }}>Add account →</Text>
            </Text>
          </Pressable>
        ) : (
          <View>
            {activeAccounts.slice(0, 4).map((acc, idx) => {
              const isCard = acc.type === 'credit_card';
              const cardDue = isCard
                ? (cardOutstandingMap.get(acc.id) ?? Math.max(0, -acc.balance))
                : 0;
              const displayAmt = isCard ? cardDue : acc.balance;

              return (
                <Pressable
                  key={acc.id}
                  onPress={onOpenAccountsTab}
                  android_ripple={{ color: tokens.accent }}
                  style={[
                    styles.listRow,
                    idx > 0
                      ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.border }
                      : null,
                  ]}
                >
                  <View style={[styles.iconBox, { backgroundColor: tokens.muted }]}>
                    <AccountMiniIcon type={acc.type} color={tokens.primary} />
                  </View>
                  <View style={styles.rowMeta}>
                    <View style={styles.nameWithDot}>
                      <Text style={[styles.rowTitle, { color: tokens.foreground }]} numberOfLines={1}>
                        {acc.name}
                      </Text>
                      {acc.isDefault ? (
                        <View style={[styles.defaultDot, { backgroundColor: tokens.primary }]} />
                      ) : null}
                    </View>
                    <Text style={[styles.rowSub, { color: tokens.mutedForeground }]}>
                      {ACCOUNT_TYPE_LABELS[acc.type]}
                      {isCard && cardDue > 0 ? ' · due' : ''}
                    </Text>
                  </View>
                  <FinanceAmount
                    value={displayAmt}
                    style={[
                      styles.rowAmt,
                      { color: isCard && cardDue > 0 ? tokens.destructive : tokens.foreground },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>
        )}
      </Card>

      {/* 3. Monthly Pulse */}
      <Card surface="card" domain="finance" style={styles.card}>
        <SectionHeader
          title="Monthly Pulse"
          subtitle={hasBudget ? `${budgetRatio}% of budget used` : `Summary for ${selectedMonthKey}`}
          action={
            <Pressable onPress={onOpenBudgetSheet} hitSlop={8} style={styles.linkRow}>
              <Text style={[styles.actionLink, { color: tokens.mutedForeground }]}>
                {hasBudget ? 'Budgets' : 'Set budget'}
              </Text>
              <ArrowRight size={13} color={tokens.mutedForeground} />
            </Pressable>
          }
        />

        <View style={styles.pulseHeadline}>
          {(() => {
            const limit = monthlySummary.dailySpendLimit;
            const status = limit?.status;
            const hasDailyLimit = status ? status !== 'setup' : hasBudget;
            const dailyLabel =
              status === 'cash_estimate'
                ? 'Cash estimate'
                : status === 'budget_estimate'
                  ? 'Budget estimate'
                  : 'Safe to spend today';
            return (
              <>
                <Text style={[styles.pulseLabel, { color: tokens.mutedForeground }]}>
                  {hasDailyLimit ? dailyLabel : 'Spent this month'}
                </Text>
                <View style={styles.pulseNumRow}>
                  <FinanceAmount
                    value={hasDailyLimit ? safeToSpend.safeToSpendDaily : monthlySummary.totalSpent}
                    style={[
                      styles.pulseValue,
                      {
                        color:
                          hasDailyLimit && safeToSpend.safeToSpendDaily < 0
                            ? tokens.destructive
                            : tokens.foreground,
                      },
                    ]}
                  />
                  {hasDailyLimit ? (
                    <Text style={[styles.pulseUnit, { color: tokens.mutedForeground }]}>
                      / day ({safeToSpend.remainingDaysInMonth}d left)
                    </Text>
                  ) : null}
                </View>
                {!hasDailyLimit ? (
                  <Text style={[styles.pulseSub, { color: tokens.mutedForeground }]}>
                    Set a monthly budget or confirm your spendable balances and payday.
                  </Text>
                ) : limit ? (
                  <View style={{ marginTop: 6, gap: 4 }}>
                    <Pressable onPress={() => setShowWhyAmount((v) => !v)} hitSlop={8}>
                      <Text style={[styles.actionLink, { color: tokens.primary }]}>
                        {showWhyAmount ? 'Hide breakdown' : 'Why this amount?'}
                      </Text>
                    </Pressable>
                    {showWhyAmount ? (
                      <View
                        style={{
                          padding: 10,
                          borderRadius: 12,
                          backgroundColor: tokens.muted,
                          gap: 4,
                        }}
                      >
                        <Text style={[styles.pulseSub, { color: tokens.foreground }]}>
                          Budget limit/day:{' '}
                          {limit.budgetDailyLimit === null ? 'Set a monthly budget' : `₹${limit.budgetDailyLimit.toLocaleString('en-IN')}`}
                        </Text>
                        <Text style={[styles.pulseSub, { color: tokens.foreground }]}>
                          Cash limit/day{limit.cashThrough ? ` (through ${limit.cashThrough})` : ''}:{' '}
                          {limit.cashDailyLimit === null ? 'Confirm balances & payday' : `₹${limit.cashDailyLimit.toLocaleString('en-IN')}`}
                        </Text>
                        {limit.shortfall > 0 ? (
                          <Text style={[styles.pulseSub, { color: tokens.destructive }]}>
                            Projected shortfall: ₹{limit.shortfall.toLocaleString('en-IN')}
                          </Text>
                        ) : null}
                        {limit.missingSchedule ? (
                          <Text style={[styles.pulseSub, { color: tokens.warning }]}>
                            Confirm recurring bill due dates for a complete estimate.
                          </Text>
                        ) : null}
                        {limit.status === 'combined' ? (
                          <Text style={[styles.pulseSub, { color: tokens.mutedForeground }]}>
                            The lower of budget and cash daily limits is used.
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </>
            );
          })()}
        </View>

        {hasBudget ? (
          <ProgressBar
            progress={budgetRatio}
            tone={budgetTone}
            height={6}
            label="Spend Pace"
            showPercentage
          />
        ) : null}

        <View style={[styles.pulseFooter, { borderTopColor: tokens.border }]}>
          <View style={styles.pulseStat}>
            <Text style={[styles.pulseStatLabel, { color: tokens.mutedForeground }]}>Income</Text>
            <FinanceAmount
              value={monthlySummary.totalIncome}
              style={[styles.pulseStatVal, { color: tokens.success }]}
            />
          </View>
          <View style={styles.pulseStat}>
            <Text style={[styles.pulseStatLabel, { color: tokens.mutedForeground }]}>Spent</Text>
            <FinanceAmount
              value={monthlySummary.totalSpent}
              style={[styles.pulseStatVal, { color: tokens.foreground }]}
            />
          </View>
          <View style={styles.pulseStat}>
            <Text style={[styles.pulseStatLabel, { color: tokens.mutedForeground }]}>Invested</Text>
            <FinanceAmount
              value={monthlySummary.totalInvested}
              style={[styles.pulseStatVal, { color: tokens.info }]}
            />
          </View>
        </View>
      </Card>

      {/* 4. Upcoming Bills & Plans */}
      <Card surface="card" domain="finance" style={styles.card}>
        <SectionHeader
          title="Upcoming"
          subtitle={
            upcomingObligations.length > 0
              ? `${upcomingObligations.length} due in 30d`
              : 'Next 30 days'
          }
          action={
            <Pressable onPress={onOpenBillsTab} hitSlop={8} style={styles.linkRow}>
              <Text style={[styles.actionLink, { color: tokens.mutedForeground }]}>
                {upcomingObligations.length > 0 ? (
                  <FinanceAmount value={upcomingTotal} />
                ) : (
                  'View all'
                )}
              </Text>
              <ArrowRight size={13} color={tokens.mutedForeground} />
            </Pressable>
          }
        />

        {upcomingObligations.length === 0 ? (
          <View style={styles.caughtUpRow}>
            <CheckCircle2 size={15} color={tokens.success} />
            <Text style={[styles.caughtUpText, { color: tokens.success }]}>
              All caught up for the next 30 days
            </Text>
          </View>
        ) : (
          <View>
            {upcomingObligations.slice(0, 4).map((item, idx) => {
              const due = formatDueText(item);
              const dueColor =
                due.tone === 'danger'
                  ? tokens.destructive
                  : due.tone === 'warn'
                    ? tokens.warning
                    : tokens.mutedForeground;

              return (
                <Pressable
                  key={item.id}
                  onPress={onOpenBillsTab}
                  android_ripple={{ color: tokens.accent }}
                  style={[
                    styles.listRow,
                    idx > 0
                      ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.border }
                      : null,
                  ]}
                >
                  <View style={styles.rowMeta}>
                    <Text style={[styles.rowTitle, { color: tokens.foreground }]} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={[styles.rowSub, { color: tokens.mutedForeground }]} numberOfLines={1}>
                      <Text style={{ color: dueColor, fontWeight: '600' }}>{due.text}</Text>
                      {item.subtitle ? ` · ${item.subtitle}` : ''}
                    </Text>
                  </View>
                  <FinanceAmount
                    value={item.amount}
                    style={[styles.rowAmt, { color: tokens.foreground }]}
                  />
                </Pressable>
              );
            })}
          </View>
        )}
      </Card>

      {/* 5. Recent Activity */}
      <Card surface="card" domain="finance" style={styles.card}>
        <SectionHeader
          title="Recent Activity"
          subtitle={`${recentTransactions.length} entries in ${selectedMonthKey}`}
          action={
            <Pressable onPress={onViewAllActivity} hitSlop={8} style={styles.linkRow}>
              <Text style={[styles.actionLink, { color: tokens.mutedForeground }]}>See all</Text>
              <ArrowRight size={13} color={tokens.mutedForeground} />
            </Pressable>
          }
        />

        {recentTransactions.length === 0 ? (
          <Pressable onPress={onAddTransaction} style={styles.emptyBlock}>
            <Text style={[styles.emptyText, { color: tokens.mutedForeground }]}>
              No transactions logged yet for {selectedMonthKey}.{' '}
              <Text style={{ color: tokens.primary, fontWeight: '600' }}>Add entry →</Text>
            </Text>
          </Pressable>
        ) : (
          <View>
            {recentTransactions.slice(0, 5).map((tx, idx) => {
              const prefix =
                tx.type === 'income' ? '+' : tx.type === 'transfer' ? '⇄ ' : '-';
              const amtColor =
                tx.type === 'income'
                  ? tokens.success
                  : tx.type === 'investment'
                    ? tokens.info
                    : tokens.foreground;

              return (
                <Pressable
                  key={tx.id}
                  onPress={() => onSelectTransaction(tx)}
                  android_ripple={{ color: tokens.accent }}
                  style={[
                    styles.listRow,
                    idx > 0
                      ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.border }
                      : null,
                  ]}
                >
                  <View style={styles.rowMeta}>
                    <Text style={[styles.rowTitle, { color: tokens.foreground }]} numberOfLines={1}>
                      {tx.merchantName || tx.title}
                    </Text>
                    <Text style={[styles.rowSub, { color: tokens.mutedForeground }]} numberOfLines={1}>
                      {categoryMap.get(tx.categoryId) ?? 'General'} · {tx.date}
                    </Text>
                  </View>
                  <FinanceAmount
                    value={tx.amount}
                    prefix={prefix}
                    style={[styles.rowAmt, { color: amtColor }]}
                  />
                </Pressable>
              );
            })}
          </View>
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  card: { gap: SPACING.sm + 2 },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  noticeLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  noticeText: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
  noticeLink: { fontSize: 12, fontWeight: '700' },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionLink: { fontSize: 12, fontWeight: '600' },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  heroLabel: { fontSize: 12, fontWeight: '600' },
  modeSwitch: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    padding: 2,
    gap: 2,
  },
  modeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  modeBtnText: { fontSize: 11, fontWeight: '600' },
  heroAmount: {
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.8,
  },
  deltaRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  deltaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  deltaValue: { fontSize: 13, fontWeight: '600' },
  deltaSuffix: { fontSize: 12 },
  sparkWrap: { marginTop: 4 },
  netWorthBarWrap: { marginTop: 6, gap: 6 },
  ratioTrack: {
    height: 6,
    borderRadius: RADII.full,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  ratioFill: { height: '100%' },
  ratioLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  ratioCaption: { fontSize: 12 },
  emptyBlock: { paddingVertical: SPACING.sm },
  emptyText: { fontSize: 13, lineHeight: 19 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    gap: SPACING.sm,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowMeta: { flex: 1, gap: 2 },
  nameWithDot: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  defaultDot: { width: 6, height: 6, borderRadius: 3 },
  rowTitle: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  rowSub: { fontSize: 12 },
  rowAmt: { fontSize: 14, fontWeight: '600' },
  pulseHeadline: { gap: 2 },
  pulseLabel: { fontSize: 12 },
  pulseNumRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  pulseValue: { fontSize: 26, fontWeight: '700', letterSpacing: -0.5 },
  pulseUnit: { fontSize: 12 },
  pulseSub: { fontSize: 12, lineHeight: 17, marginTop: 2 },
  pulseFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: SPACING.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: SPACING.sm,
  },
  pulseStat: { flex: 1, gap: 2 },
  pulseStatLabel: { fontSize: 11 },
  pulseStatVal: { fontSize: 14, fontWeight: '700' },
  caughtUpRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  caughtUpText: { fontSize: 13, fontWeight: '600' },
});
