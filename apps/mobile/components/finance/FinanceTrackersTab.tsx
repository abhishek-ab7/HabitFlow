import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  HeartHandshake,
  Landmark,
  List,
  Pencil,
  PiggyBank,
  Plus,
  Repeat,
  TrendingUp,
  Users,
} from 'lucide-react-native';
import {
  calculateCommitmentLedger,
  calculateFriendLedgerGroups,
  getIstIsoDate,
  type DebtRecord,
  type EmiTracker,
  type FinanceRecurringBill,
  type FinanceSipPlan,
  type FinanceTransaction,
  type FinancialObligationItem,
  type FriendLedgerGroup,
  type Goal,
  type MonthlyCommitment,
} from '@habitflow/core';
import { useFinanceStore, useGoalStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, Chip, EmptyState, ModalSheet } from '../ui';
import { BillCalendar } from './BillCalendar';
import { BillsTrackerList, EmisTrackerList } from './BillsAndEmisSection';
import { DebtPayoffSimulator } from './DebtPayoffSimulator';
import { buildFriendSettlementText, formatInr } from './finance-format';
import { SavingsDepositSheet } from './SavingsDepositSheet';
import { SavingsGoalSheet } from './SavingsGoalSheet';
import { SavingsGoalsSection } from './SavingsGoalsSection';
import { FinanceAmount } from './shared/FinancePrivacyContext';
import {
  CommitmentsTrackerList,
  FriendsDebtTrackerList,
} from './TrackerCommitmentAndFriends';
import { TrackerSheetsHost, type TrackerModalTarget } from './TrackerSheetsHost';

export type TrackerCategory =
  | 'all'
  | 'savings'
  | 'bills'
  | 'emis'
  | 'sips'
  | 'commitments'
  | 'friends';

export interface FinanceTrackersTabProps {
  selectedMonthKey: string;
  recurringBills: FinanceRecurringBill[];
  emiTrackers: EmiTracker[];
  sipPlans: FinanceSipPlan[];
  commitments: MonthlyCommitment[];
  debtRecords: DebtRecord[];
  transactions: FinanceTransaction[];
  upcomingObligations?: FinancialObligationItem[];
  onLogCommitmentPayment?: (commitmentId: string) => void;
  onLogDebtPayment?: (debtId: string) => void;
  filterSignal?: { category: TrackerCategory; nonce: number } | null;
}

function CollapsibleTrackerSection({
  title,
  count,
  icon: Icon,
  defaultOpen,
  forceOpen,
  children,
}: {
  title: string;
  count: number;
  icon: React.ComponentType<{ size?: number; color?: string }>;
  defaultOpen: boolean;
  forceOpen?: boolean;
  children: React.ReactNode;
}) {
  const { tokens } = useAppTheme();
  const [open, setOpen] = useState(defaultOpen);
  const isOpen = forceOpen ? true : open;

  return (
    <Card surface="card" domain="finance" style={styles.sectionShell}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        style={styles.sectionHeaderRow}
      >
        <View style={styles.sectionTitleGroup}>
          <Icon size={16} color={tokens.mutedForeground} />
          <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>{title}</Text>
          <Text style={[styles.sectionCount, { color: tokens.mutedForeground }]}>
            · {count} active
          </Text>
        </View>
        {isOpen ? (
          <ChevronDown size={16} color={tokens.mutedForeground} />
        ) : (
          <ChevronRight size={16} color={tokens.mutedForeground} />
        )}
      </Pressable>

      {isOpen ? (
        <View style={[styles.sectionBody, { borderTopColor: tokens.border }]}>
          {children}
        </View>
      ) : null}
    </Card>
  );
}

export function FinanceTrackersTab({
  selectedMonthKey,
  recurringBills,
  emiTrackers,
  sipPlans,
  commitments,
  debtRecords,
  transactions,
  upcomingObligations = [],
  onLogCommitmentPayment,
  onLogDebtPayment,
  filterSignal,
}: FinanceTrackersTabProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [categoryFilter, setCategoryFilter] = useState<TrackerCategory>('all');
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [modalTarget, setModalTarget] = useState<TrackerModalTarget | null>(null);
  const [savingsGoalSheetOpen, setSavingsGoalSheetOpen] = useState(false);
  const [editingSavingsGoal, setEditingSavingsGoal] = useState<Goal | null>(null);
  const [depositGoal, setDepositGoal] = useState<Goal | null>(null);
  const [depositDirection, setDepositDirection] = useState<'deposit' | 'withdrawal'>('deposit');
  const todayIso = getIstIsoDate();

  React.useEffect(() => {
    if (!filterSignal) return;
    setViewMode('list');
    setCategoryFilter(filterSignal.category);
  }, [filterSignal]);

  const goals = useGoalStore((s) => s.goals);
  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const createTransaction = useFinanceStore((s) => s.createTransaction);
  const updateRecurringBill = useFinanceStore((s) => s.updateRecurringBill);
  const updateEmiTracker = useFinanceStore((s) => s.updateEmiTracker);
  const updateSipPlan = useFinanceStore((s) => s.updateSipPlan);

  const defaultAccountId =
    accounts.find((a) => a.isDefault && !a.archived)?.id ?? accounts[0]?.id ?? 'default';
  const defaultCategoryId = categories[0]?.id ?? 'other';

  const savingsGoals = useMemo(
    () =>
      goals.filter(
        (g) =>
          !g.archived &&
          !(g as { deletedAt?: string | null }).deletedAt &&
          g.areaOfLife === 'finance' &&
          g.financialLink?.type === 'savings_target'
      ),
    [goals]
  );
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

  const totalUpcoming = useMemo(
    () => upcomingObligations.reduce((sum, item) => sum + item.amount, 0),
    [upcomingObligations]
  );

  const counts = {
    all:
      savingsGoals.length +
      activeBills.length +
      activeEmis.length +
      activeSips.length +
      commitmentLedgers.length +
      friendGroups.length,
    savings: savingsGoals.length,
    bills: activeBills.length,
    emis: activeEmis.length,
    sips: activeSips.length,
    commitments: commitmentLedgers.length,
    friends: friendGroups.length,
  };

  const filterChips: Array<{ id: TrackerCategory; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'savings', label: 'Savings', count: counts.savings },
    { id: 'bills', label: 'Bills', count: counts.bills },
    { id: 'emis', label: 'EMIs', count: counts.emis },
    { id: 'sips', label: 'SIPs', count: counts.sips },
    { id: 'commitments', label: 'Commitments', count: counts.commitments },
    { id: 'friends', label: 'Friends', count: counts.friends },
  ];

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

  const addOptions: Array<{ label: string; kind: TrackerModalTarget['kind'] }> = [
    { label: 'Recurring Bill / Subscription', kind: 'bill' },
    { label: 'EMI Loan', kind: 'emi' },
    { label: 'SIP Investment Plan', kind: 'sip' },
    { label: 'Monthly Commitment', kind: 'commitment' },
    { label: 'Friend Debt / Split', kind: 'debt' },
  ];

  return (
    <View style={styles.container}>
      <Card surface="card" domain="finance" style={styles.summaryBar}>
        <View style={styles.summaryLeft}>
          <Text style={[styles.summaryLabel, { color: tokens.mutedForeground }]}>
            Due next 30d ({upcomingObligations.length})
          </Text>
          <FinanceAmount
            value={totalUpcoming}
            style={[styles.summaryTotal, { color: tokens.foreground }]}
          />
        </View>

        <View style={styles.summaryActions}>
          <View style={[styles.viewToggle, { backgroundColor: tokens.muted }]}>
            <Pressable
              onPress={() => setViewMode('list')}
              style={[
                styles.viewBtn,
                viewMode === 'list' ? { backgroundColor: tokens.card } : null,
              ]}
            >
              <List
                size={14}
                color={viewMode === 'list' ? tokens.foreground : tokens.mutedForeground}
              />
              <Text
                style={[
                  styles.viewBtnText,
                  { color: viewMode === 'list' ? tokens.foreground : tokens.mutedForeground },
                ]}
              >
                List
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setViewMode('calendar')}
              style={[
                styles.viewBtn,
                viewMode === 'calendar' ? { backgroundColor: tokens.card } : null,
              ]}
            >
              <CalendarDays
                size={14}
                color={viewMode === 'calendar' ? tokens.foreground : tokens.mutedForeground}
              />
              <Text
                style={[
                  styles.viewBtnText,
                  { color: viewMode === 'calendar' ? tokens.foreground : tokens.mutedForeground },
                ]}
              >
                Calendar
              </Text>
            </Pressable>
          </View>

          <Pressable
            onPress={() => setAddSheetOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Add bill or plan"
            style={[styles.addPlanBtn, { backgroundColor: tokens.primary }]}
          >
            <Plus size={16} color={tokens.primaryForeground} />
          </Pressable>
        </View>
      </Card>

      {viewMode === 'calendar' ? (
        <BillCalendar />
      ) : (
        <View style={styles.listStack}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {filterChips.map((chip) => (
              <Chip
                key={chip.id}
                label={`${chip.label} (${chip.count})`}
                selected={categoryFilter === chip.id}
                onPress={() => setCategoryFilter(chip.id)}
              />
            ))}
          </ScrollView>

          {categoryFilter === 'all' || categoryFilter === 'savings' ? (
            <CollapsibleTrackerSection
              title="Savings Goals"
              count={counts.savings}
              icon={PiggyBank}
              defaultOpen={counts.savings > 0}
              forceOpen={categoryFilter === 'savings'}
            >
              <SavingsGoalsSection
                variant="section"
                onAddGoal={() => {
                  setEditingSavingsGoal(null);
                  setSavingsGoalSheetOpen(true);
                }}
                onEditGoal={(goal) => {
                  setEditingSavingsGoal(goal);
                  setSavingsGoalSheetOpen(true);
                }}
                onDeposit={(goal) => {
                  setDepositDirection('deposit');
                  setDepositGoal(goal);
                }}
                onWithdraw={(goal) => {
                  setDepositDirection('withdrawal');
                  setDepositGoal(goal);
                }}
              />
            </CollapsibleTrackerSection>
          ) : null}

          {categoryFilter === 'all' || categoryFilter === 'bills' ? (
            <CollapsibleTrackerSection
              title="Bills & Subscriptions"
              count={counts.bills}
              icon={Repeat}
              defaultOpen={counts.bills > 0}
              forceOpen={categoryFilter === 'bills'}
            >
              <BillsTrackerList
                bills={activeBills}
                selectedMonthKey={selectedMonthKey}
                onPayBill={(bill) => void handlePayBill(bill)}
                onEditBill={(bill) => setModalTarget({ kind: 'bill', bill })}
              />
            </CollapsibleTrackerSection>
          ) : null}

          {categoryFilter === 'all' || categoryFilter === 'emis' ? (
            <CollapsibleTrackerSection
              title="EMIs & Loan Payoff"
              count={counts.emis}
              icon={Landmark}
              defaultOpen={counts.emis > 0}
              forceOpen={categoryFilter === 'emis'}
            >
              <View style={styles.subSectionGap}>
                <EmisTrackerList
                  emis={activeEmis}
                  selectedMonthKey={selectedMonthKey}
                  onLogEmi={(emi) => void handleLogEmi(emi)}
                  onEditEmi={(emi) => setModalTarget({ kind: 'emi', emi })}
                />
                {activeEmis.length > 0 ? <DebtPayoffSimulator /> : null}
              </View>
            </CollapsibleTrackerSection>
          ) : null}

          {categoryFilter === 'all' || categoryFilter === 'sips' ? (
            <CollapsibleTrackerSection
              title="SIPs & Investments"
              count={counts.sips}
              icon={TrendingUp}
              defaultOpen={counts.sips > 0}
              forceOpen={categoryFilter === 'sips'}
            >
              {activeSips.length === 0 ? (
                <EmptyState
                  icon={<TrendingUp size={22} color={tokens.primary} />}
                  title="No active SIP plans"
                  subtitle="Track mutual fund SIPs, stocks, and gold investments."
                />
              ) : (
                <View style={styles.subSectionGap}>
                  {activeSips.map((sip) => {
                    const isDone = sip.lastInvestedMonthKey === selectedMonthKey;
                    return (
                      <View
                        key={sip.id}
                        style={[styles.sipCard, { borderColor: tokens.border }]}
                      >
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
                      </View>
                    );
                  })}
                </View>
              )}
            </CollapsibleTrackerSection>
          ) : null}

          {categoryFilter === 'all' || categoryFilter === 'commitments' ? (
            <CollapsibleTrackerSection
              title="Monthly Commitments"
              count={counts.commitments}
              icon={HeartHandshake}
              defaultOpen={counts.commitments > 0}
              forceOpen={categoryFilter === 'commitments'}
            >
              <CommitmentsTrackerList
                ledgers={commitmentLedgers}
                onEditCommitment={(commitment) => setModalTarget({ kind: 'commitment', commitment })}
                onLogCommitmentPayment={onLogCommitmentPayment}
              />
            </CollapsibleTrackerSection>
          ) : null}

          {categoryFilter === 'all' || categoryFilter === 'friends' ? (
            <CollapsibleTrackerSection
              title="Friends & Splits"
              count={counts.friends}
              icon={Users}
              defaultOpen={counts.friends > 0}
              forceOpen={categoryFilter === 'friends'}
            >
              <FriendsDebtTrackerList
                friendGroups={friendGroups}
                onShareUpiSettlement={(group) => void handleShareUpiSettlement(group)}
                onEditDebtRecord={(debt) => setModalTarget({ kind: 'debt', debt })}
                onLogDebtPayment={onLogDebtPayment}
              />
            </CollapsibleTrackerSection>
          ) : null}
        </View>
      )}

      <ModalSheet
        visible={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        title="Add Bill or Plan"
      >
        <View>
          <Pressable
            onPress={() => {
              setAddSheetOpen(false);
              setEditingSavingsGoal(null);
              setSavingsGoalSheetOpen(true);
            }}
            style={styles.addOptionRow}
          >
            <Text style={[styles.addOptionText, { color: tokens.foreground }]}>
              Savings Goal Target
            </Text>
            <ChevronRight size={16} color={tokens.mutedForeground} />
          </Pressable>
          {addOptions.map((opt) => (
            <Pressable
              key={opt.kind}
              onPress={() => {
                setAddSheetOpen(false);
                setModalTarget({ kind: opt.kind });
              }}
              style={[
                styles.addOptionRow,
                { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.border },
              ]}
            >
              <Text style={[styles.addOptionText, { color: tokens.foreground }]}>{opt.label}</Text>
              <ChevronRight size={16} color={tokens.mutedForeground} />
            </Pressable>
          ))}
        </View>
      </ModalSheet>

      <TrackerSheetsHost target={modalTarget} onClose={() => setModalTarget(null)} />

      <SavingsGoalSheet
        visible={savingsGoalSheetOpen}
        editingGoal={editingSavingsGoal}
        onClose={() => {
          setSavingsGoalSheetOpen(false);
          setEditingSavingsGoal(null);
        }}
      />

      <SavingsDepositSheet
        visible={depositGoal !== null}
        goal={depositGoal}
        initialDirection={depositDirection}
        onClose={() => setDepositGoal(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  summaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  summaryLeft: { gap: 2 },
  summaryLabel: { fontSize: 11, fontWeight: '600' },
  summaryTotal: { fontSize: 18, fontWeight: '700' },
  summaryActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  viewToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    padding: 2,
    gap: 2,
  },
  viewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  viewBtnText: { fontSize: 12, fontWeight: '600' },
  addPlanBtn: {
    width: 32,
    height: 32,
    borderRadius: RADII.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listStack: { gap: SPACING.sm + 2 },
  filterRow: { gap: SPACING.xs + 2, paddingVertical: 2 },
  sectionShell: { padding: 0, overflow: 'hidden' },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: 14,
  },
  sectionTitleGroup: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  sectionTitle: { fontSize: 14, fontWeight: '700' },
  sectionCount: { fontSize: 12 },
  sectionBody: {
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: SPACING.md,
  },
  subSectionGap: { gap: SPACING.sm },
  sipCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: SPACING.xs + 2,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  metaCol: { flex: 1, gap: 2 },
  title: { fontSize: 14, fontWeight: '700' },
  sub: { fontSize: 12 },
  amount: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  paidText: { fontSize: 12, fontWeight: '600' },
  addOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  addOptionText: { fontSize: 15, fontWeight: '600' },
});
