import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Pencil, Plus, TrendingUp } from 'lucide-react-native';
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
import { Button, Card, Chip, EmptyState } from '../ui';
import { BillCalendar } from './BillCalendar';
import { BillsTrackerList, EmisTrackerList } from './BillsAndEmisSection';
import { DebtPayoffSimulator } from './DebtPayoffSimulator';
import { buildFriendSettlementText, formatInr } from './finance-format';
import {
  CommitmentsTrackerList,
  FriendsDebtTrackerList,
} from './TrackerCommitmentAndFriends';
import { TrackerSheetsHost, type TrackerModalTarget } from './TrackerSheetsHost';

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
  const [modalTarget, setModalTarget] = useState<TrackerModalTarget | null>(null);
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
      <View style={styles.topControls}>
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
        <Button
          label={`+ Add ${SUB_TABS.find((t) => t.key === subTab)?.label.replace(/s$/, '') ?? 'Item'}`}
          size="sm"
          variant="primary"
          leftIcon={<Plus size={14} color={tokens.primaryForeground} />}
          onPress={() => {
            const kindMap: Record<TrackerSubTab, TrackerModalTarget['kind']> = {
              bills: 'bill',
              emis: 'emi',
              sips: 'sip',
              commitments: 'commitment',
              friends: 'debt',
            };
            setModalTarget({ kind: kindMap[subTab] });
          }}
        />
      </View>

      {subTab === 'bills' ? (
        <BillsTrackerList
          bills={activeBills}
          selectedMonthKey={selectedMonthKey}
          onPayBill={(bill) => void handlePayBill(bill)}
          onEditBill={(bill) => setModalTarget({ kind: 'bill', bill })}
        />
      ) : null}

      {subTab === 'emis' ? (
        <EmisTrackerList
          emis={activeEmis}
          selectedMonthKey={selectedMonthKey}
          onLogEmi={(emi) => void handleLogEmi(emi)}
          onEditEmi={(emi) => setModalTarget({ kind: 'emi', emi })}
        />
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
                  <Pressable onPress={() => setModalTarget({ kind: 'sip', sip })} hitSlop={8}>
                    <Pencil size={15} color={tokens.primary} />
                  </Pressable>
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

      {subTab === 'bills' ? <BillCalendar /> : null}
      {subTab === 'emis' ? <DebtPayoffSimulator /> : null}

      {subTab === 'commitments' ? (
        <CommitmentsTrackerList
          ledgers={commitmentLedgers}
          onEditCommitment={(commitment) => setModalTarget({ kind: 'commitment', commitment })}
        />
      ) : null}

      {subTab === 'friends' ? (
        <FriendsDebtTrackerList
          friendGroups={friendGroups}
          onShareUpiSettlement={(group) => void handleShareUpiSettlement(group)}
          onEditDebtRecord={(debt) => setModalTarget({ kind: 'debt', debt })}
        />
      ) : null}

      <TrackerSheetsHost target={modalTarget} onClose={() => setModalTarget(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  topControls: { gap: SPACING.sm },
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
