import React, { useMemo, useState } from 'react';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { CalendarClock, CheckCircle2, Landmark, TrendingUp } from 'lucide-react-native';
import {
  calculateCommitmentLedger,
  calculateFriendLedgerGroups,
  getIstIsoDate,
  type DebtRecord,
  type EmiTracker,
  type FinanceRecurringBill,
  type FinanceSipPlan,
  type FinanceTransaction,
  type FriendLedgerGroup,
  type MonthlyCommitment,
} from '@habitflow/core';
import { useFinanceStore } from '@habitflow/controllers';
import { SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, Chip, EmptyState, ProgressBar } from '../ui';
import { buildFriendSettlementText, formatInr } from './finance-format';
import {
  CommitmentsTrackerList,
  FriendsDebtTrackerList,
} from './TrackerCommitmentAndFriends';

type TrackerSubTab = 'bills' | 'emis' | 'sips' | 'commitments' | 'friends';

const SUB_TABS: Array<{ key: TrackerSubTab; label: string }> = [
  { key: 'bills', label: 'Bills' },
  { key: 'emis', label: 'EMIs' },
  { key: 'sips', label: 'SIPs' },
  { key: 'commitments', label: 'Commitments' },
  { key: 'friends', label: 'Friends Debt' },
];

export interface FinanceTrackersTabProps {
  selectedMonthKey: string;
  recurringBills: FinanceRecurringBill[];
  emiTrackers: EmiTracker[];
  sipPlans: FinanceSipPlan[];
  commitments: MonthlyCommitment[];
  debtRecords: DebtRecord[];
  transactions: FinanceTransaction[];
}

export function FinanceTrackersTab({
  selectedMonthKey,
  recurringBills,
  emiTrackers,
  sipPlans,
  commitments,
  debtRecords,
  transactions,
}: FinanceTrackersTabProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const [subTab, setSubTab] = useState<TrackerSubTab>('bills');
  const todayIso = getIstIsoDate();

  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const createTransaction = useFinanceStore((s) => s.createTransaction);
  const updateRecurringBill = useFinanceStore((s) => s.updateRecurringBill);
  const updateEmiTracker = useFinanceStore((s) => s.updateEmiTracker);
  const updateSipPlan = useFinanceStore((s) => s.updateSipPlan);

  const defaultAccountId =
    accounts.find((a) => a.isDefault && !a.archived)?.id ?? accounts[0]?.id ?? 'default';
  const defaultCategoryId = categories[0]?.id ?? 'other';

  const activeBills = useMemo(
    () => recurringBills.filter((b) => b.isActive && !b.deletedAt),
    [recurringBills]
  );
  const activeEmis = useMemo(
    () => emiTrackers.filter((e) => e.status === 'active' && !e.deletedAt),
    [emiTrackers]
  );
  const activeSips = useMemo(
    () => sipPlans.filter((s) => s.isActive && !s.deletedAt),
    [sipPlans]
  );
  const commitmentLedgers = useMemo(
    () =>
      commitments
        .filter((c) => c.isActive && !c.deletedAt)
        .map((c) => calculateCommitmentLedger(c, selectedMonthKey, transactions)),
    [commitments, selectedMonthKey, transactions]
  );
  const friendGroups = useMemo(
    () => calculateFriendLedgerGroups(debtRecords),
    [debtRecords]
  );

  const handlePayBill = async (bill: FinanceRecurringBill) => {
    await createTransaction({
      title: bill.name,
      amount: bill.amount,
      type: 'expense',
      categoryId: bill.categoryId || defaultCategoryId,
      accountId: bill.accountId || defaultAccountId,
      date: todayIso,
      isRecurring: true,
    });
    await updateRecurringBill(bill.id, { lastPaidMonthKey: selectedMonthKey });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  };

  const handleLogEmi = async (emi: EmiTracker) => {
    await createTransaction({
      title: `${emi.loanName} EMI`,
      amount: emi.emiAmount,
      type: 'expense',
      categoryId: emi.categoryId || defaultCategoryId,
      accountId: emi.accountId || defaultAccountId,
      date: todayIso,
      linkedEmiId: emi.id,
    });
    const nextPaid = Math.min(emi.tenureMonths, emi.paidMonths + 1);
    await updateEmiTracker(emi.id, {
      paidMonths: nextPaid,
      lastPaidMonthKey: selectedMonthKey,
      status: nextPaid >= emi.tenureMonths ? 'completed' : 'active',
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  };

  const handleLogSip = async (sip: FinanceSipPlan) => {
    await createTransaction({
      title: `${sip.name} SIP`,
      amount: sip.monthlyAmount,
      type: 'investment',
      categoryId: sip.categoryId || defaultCategoryId,
      accountId: sip.accountId || defaultAccountId,
      date: todayIso,
      linkedSipId: sip.id,
    });
    await updateSipPlan(sip.id, {
      totalInvested: sip.totalInvested + sip.monthlyAmount,
      currentValue: sip.currentValue + sip.monthlyAmount,
      lastInvestedMonthKey: selectedMonthKey,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  };

  const handleShareUpiSettlement = async (group: FriendLedgerGroup) => {
    void Haptics.selectionAsync().catch(() => undefined);
    const message = buildFriendSettlementText(group);
    await Share.share({
      title: `UPI Settlement · ${group.friendName}`,
      message,
    }).catch(() => undefined);
  };

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.subTabRow}
      >
        {SUB_TABS.map((tab) => (
          <Chip
            key={tab.key}
            label={tab.label}
            selected={subTab === tab.key}
            onPress={() => setSubTab(tab.key)}
          />
        ))}
      </ScrollView>

      {subTab === 'bills' ? (
        activeBills.length === 0 ? (
          <EmptyState
            icon={<CalendarClock size={26} color={tokens.primary} />}
            title="No recurring bills"
            subtitle="Track rent, WiFi, electricity, and OTT subscriptions here."
          />
        ) : (
          activeBills.map((bill) => {
            const isPaid = bill.lastPaidMonthKey === selectedMonthKey;
            return (
              <Card key={bill.id} style={styles.itemCard}>
                <View style={styles.row}>
                  <View style={styles.metaCol}>
                    <Text style={[styles.title, { color: tokens.foreground }]}>{bill.name}</Text>
                    <Text style={[styles.sub, { color: tokens.mutedForeground }]}>
                      Due day {bill.dueDayOfMonth} · {bill.cadence}
                    </Text>
                  </View>
                  <Text style={[styles.amount, { color: tokens.foreground }]}>
                    {formatInr(bill.amount)}
                  </Text>
                </View>
                <View style={styles.actionRow}>
                  {isPaid ? (
                    <View style={styles.paidBadge}>
                      <CheckCircle2 size={14} color={tokens.success} />
                      <Text style={[styles.paidText, { color: tokens.success }]}>
                        Paid for {selectedMonthKey}
                      </Text>
                    </View>
                  ) : (
                    <Button
                      label="Mark Paid"
                      size="sm"
                      variant="secondary"
                      onPress={() => void handlePayBill(bill)}
                    />
                  )}
                </View>
              </Card>
            );
          })
        )
      ) : null}

      {subTab === 'emis' ? (
        activeEmis.length === 0 ? (
          <EmptyState
            icon={<Landmark size={26} color={tokens.primary} />}
            title="No active EMIs"
            subtitle="Active loan EMIs and repayment progress will appear here."
          />
        ) : (
          activeEmis.map((emi) => {
            const pct =
              emi.tenureMonths > 0 ? Math.round((emi.paidMonths / emi.tenureMonths) * 100) : 0;
            const isPaid = emi.lastPaidMonthKey === selectedMonthKey;
            return (
              <Card key={emi.id} style={styles.itemCard}>
                <View style={styles.row}>
                  <View style={styles.metaCol}>
                    <Text style={[styles.title, { color: tokens.foreground }]}>{emi.loanName}</Text>
                    <Text style={[styles.sub, { color: tokens.mutedForeground }]}>
                      {emi.lenderName} · Day {emi.billingDayOfMonth} · {emi.paidMonths}/
                      {emi.tenureMonths} paid
                    </Text>
                  </View>
                  <Text style={[styles.amount, { color: tokens.destructive }]}>
                    {formatInr(emi.emiAmount)}/mo
                  </Text>
                </View>
                <ProgressBar progress={pct} tone="primary" height={7} showPercentage label="Tenure Paid" />
                {!isPaid ? (
                  <Button
                    label="Log EMI Payment"
                    size="sm"
                    variant="secondary"
                    onPress={() => void handleLogEmi(emi)}
                  />
                ) : (
                  <Text style={[styles.paidText, { color: tokens.success }]}>
                    Paid for {selectedMonthKey}
                  </Text>
                )}
              </Card>
            );
          })
        )
      ) : null}

      {subTab === 'sips' ? (
        activeSips.length === 0 ? (
          <EmptyState
            icon={<TrendingUp size={26} color={tokens.primary} />}
            title="No active SIP plans"
            subtitle="Track mutual fund SIPs, stocks, and gold investments."
          />
        ) : (
          activeSips.map((sip) => {
            const isDone = sip.lastInvestedMonthKey === selectedMonthKey;
            return (
              <Card key={sip.id} style={styles.itemCard}>
                <View style={styles.row}>
                  <View style={styles.metaCol}>
                    <Text style={[styles.title, { color: tokens.foreground }]}>{sip.name}</Text>
                    <Text style={[styles.sub, { color: tokens.mutedForeground }]}>
                      {sip.platform ?? sip.assetClass} · Day {sip.sipDayOfMonth}
                    </Text>
                  </View>
                  <Text style={[styles.amount, { color: tokens.info }]}>
                    {formatInr(sip.monthlyAmount)}/mo
                  </Text>
                </View>
                <Text style={[styles.sub, { color: tokens.mutedForeground }]}>
                  Invested: {formatInr(sip.totalInvested)} · Value: {formatInr(sip.currentValue)}
                </Text>
                {!isDone ? (
                  <Button
                    label="Log Monthly SIP"
                    size="sm"
                    variant="secondary"
                    onPress={() => void handleLogSip(sip)}
                  />
                ) : (
                  <Text style={[styles.paidText, { color: tokens.success }]}>
                    Invested for {selectedMonthKey}
                  </Text>
                )}
              </Card>
            );
          })
        )
      ) : null}

      {subTab === 'commitments' ? <CommitmentsTrackerList ledgers={commitmentLedgers} /> : null}

      {subTab === 'friends' ? (
        <FriendsDebtTrackerList
          friendGroups={friendGroups}
          onShareUpiSettlement={(group) => void handleShareUpiSettlement(group)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  subTabRow: { flexDirection: 'row', gap: SPACING.xs + 2, paddingVertical: 2 },
  itemCard: { gap: SPACING.sm + 2 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  metaCol: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 12 },
  amount: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  actionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start' },
  paidBadge: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  paidText: { fontSize: 12, fontWeight: '700' },
});
