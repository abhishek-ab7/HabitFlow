import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AppState,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  MoreHorizontal,
  Plus,
} from 'lucide-react-native';
import { getIstIsoDate, type FinanceTransaction, type Goal } from '@habitflow/core';
import { useFinanceOverviewController, useFinanceStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useMobileApp } from '../../services/bootstrap';
import { useAppTheme } from '../../theme/ThemeProvider';
import { ScreenHeader } from '../../components/ui';
import { BiometricFinanceGate } from '../../components/security/BiometricFinanceGate';
import { SmsImportSheet } from '../../components/sms-capture/SmsImportSheet';
import {
  clearPendingSharedPayloads,
  getPendingSharedPayloads,
  subscribeToSharedPayloads,
  type SharedPayload,
} from '../../native-modules/android-sms-capture';
import {
  AddTransactionSheet,
  AskFinancesSheet,
  FinanceAccountsTab,
  FinanceActivityTab,
  FinanceOverviewTab,
  FinanceQuickActionsSheet,
  FinanceTrackersTab,
  MonthlyBudgetSheet,
  ReceiptCameraScanner,
  SavingsDepositSheet,
  SavingsGoalSheet,
  WeeklyWrappedSheet,
  formatMonthLabel,
  shiftMonthKey,
  type TrackerCategory,
} from '../../components/finance';
import {
  FinancePrivacyProvider,
  useFinancePrivacy,
} from '../../components/finance/shared/FinancePrivacyContext';

type FinanceHubTab = 'overview' | 'activity' | 'trackers' | 'accounts';

const HUB_TABS: Array<{ key: FinanceHubTab; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'activity', label: 'Activity' },
  { key: 'trackers', label: 'Bills' },
  { key: 'accounts', label: 'Accounts' },
];

function FinanceScreenBody(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { tokens } = useAppTheme();
  const { triggerSync } = useMobileApp();
  const { isPrivate, togglePrivate } = useFinancePrivacy();
  const todayIso = getIstIsoDate();
  const overview = useFinanceOverviewController(todayIso);

  const transactions = useFinanceStore((s) => s.transactions);
  const creditCardStatements = useFinanceStore((s) => s.creditCardStatements);
  const recurringBills = useFinanceStore((s) => s.financeRecurringBills);
  const emiTrackers = useFinanceStore((s) => s.emiTrackers);
  const sipPlans = useFinanceStore((s) => s.financeSipPlans);
  const commitments = useFinanceStore((s) => s.monthlyCommitments);
  const debtRecords = useFinanceStore((s) => s.debtRecords);
  const getUpcomingObligations = useFinanceStore((s) => s.getUpcomingObligations);

  const [activeTab, setActiveTab] = useState<FinanceHubTab>('overview');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [reviewFilterSignal, setReviewFilterSignal] = useState(0);

  const [txSheetVisible, setTxSheetVisible] = useState(false);
  const [editingTx, setEditingTx] = useState<FinanceTransaction | null>(null);
  const [defaultCommitmentId, setDefaultCommitmentId] = useState<string | null>(null);
  const [defaultDebtId, setDefaultDebtId] = useState<string | null>(null);
  const [actionsSheetVisible, setActionsSheetVisible] = useState(false);
  const [budgetSheetVisible, setBudgetSheetVisible] = useState(false);
  const [askAiVisible, setAskAiVisible] = useState(false);
  const [scannerVisible, setScannerVisible] = useState(false);
  const [sharedImageUris, setSharedImageUris] = useState<string[] | undefined>(undefined);
  const [smsSheetVisible, setSmsSheetVisible] = useState(false);
  const [sharedText, setSharedText] = useState<string | null>(null);
  const [wrappedVisible, setWrappedVisible] = useState(false);
  const [savingsGoalSheetOpen, setSavingsGoalSheetOpen] = useState(false);
  const [editingSavingsGoal, setEditingSavingsGoal] = useState<Goal | null>(null);
  const [depositGoal, setDepositGoal] = useState<Goal | null>(null);
  const [depositDirection, setDepositDirection] = useState<'deposit' | 'withdrawal'>('deposit');
  const [trackerFilterSignal, setTrackerFilterSignal] = useState<{
    category: TrackerCategory;
    nonce: number;
  } | null>(null);

  const handleSharedPayloads = useCallback((payloads: SharedPayload[]) => {
    if (payloads.length === 0) return;
    const imageUris = payloads
      .flatMap((p) => p.imageUris ?? [])
      .filter((uri) => typeof uri === 'string' && uri.trim().length > 0)
      .slice(0, 5);

    if (imageUris.length > 0) {
      setSmsSheetVisible(false);
      setSharedText(null);
      setSharedImageUris(imageUris);
      setScannerVisible(true);
      return;
    }

    const latestTextPayload = [...payloads]
      .reverse()
      .find((p) => typeof p.text === 'string' && p.text.trim().length > 0);
    if (latestTextPayload?.text) {
      setScannerVisible(false);
      setSharedImageUris(undefined);
      setSharedText(latestTextPayload.text);
      setSmsSheetVisible(true);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const drainPendingShares = () => {
      void getPendingSharedPayloads()
        .then(async (payloads) => {
          if (!active || payloads.length === 0) return;
          await clearPendingSharedPayloads();
          if (active) {
            handleSharedPayloads(payloads);
          }
        })
        .catch(() => undefined);
    };

    drainPendingShares();

    const unsubShare = subscribeToSharedPayloads((payload) => {
      if (!active) return;
      void clearPendingSharedPayloads().catch(() => undefined);
      handleSharedPayloads([payload]);
    });

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        drainPendingShares();
      }
    });

    return () => {
      active = false;
      unsubShare();
      appStateSub.remove();
    };
  }, [handleSharedPayloads]);

  const upcoming30d = useMemo(
    () => getUpcomingObligations(todayIso, 30),
    [
      getUpcomingObligations,
      todayIso,
      transactions,
      recurringBills,
      emiTrackers,
      sipPlans,
      commitments,
      debtRecords,
    ]
  );

  const needsReviewCount = useMemo(
    () =>
      transactions.filter(
        (t) => !t.deletedAt && t.monthKey === overview.selectedMonthKey && t.needsReview
      ).length,
    [transactions, overview.selectedMonthKey]
  );

  const handleRefresh = useCallback(async () => {
    void Haptics.selectionAsync().catch(() => undefined);
    setIsRefreshing(true);
    try {
      await triggerSync();
    } finally {
      setIsRefreshing(false);
    }
  }, [triggerSync]);

  const openNewTransaction = useCallback(() => {
    setEditingTx(null);
    setDefaultCommitmentId(null);
    setDefaultDebtId(null);
    setTxSheetVisible(true);
  }, []);

  const openEditTransaction = useCallback((tx: FinanceTransaction) => {
    setEditingTx(tx);
    setDefaultCommitmentId(null);
    setDefaultDebtId(null);
    setTxSheetVisible(true);
  }, []);

  const openLogCommitmentPayment = useCallback((commitmentId: string) => {
    setEditingTx(null);
    setDefaultDebtId(null);
    setDefaultCommitmentId(commitmentId);
    setTxSheetVisible(true);
  }, []);

  const openLogDebtPayment = useCallback((debtId: string) => {
    setEditingTx(null);
    setDefaultCommitmentId(null);
    setDefaultDebtId(debtId);
    setTxSheetVisible(true);
  }, []);

  const handleOpenReviewInActivity = useCallback(() => {
    setReviewFilterSignal((n) => n + 1);
    setActiveTab('activity');
  }, []);

  const handleOpenSavingsTab = useCallback(() => {
    setTrackerFilterSignal((prev) => ({
      category: 'savings',
      nonce: (prev?.nonce ?? 0) + 1,
    }));
    setActiveTab('trackers');
  }, []);

  const bottomPadding = Math.max(insets.bottom, 16) + 84;

  const refreshControl = (
    <RefreshControl
      refreshing={isRefreshing}
      onRefresh={() => void handleRefresh()}
      colors={[tokens.primary]}
      progressBackgroundColor={tokens.card}
    />
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top']}>
      <ScreenHeader
        title="Finance"
        bordered={false}
        rightAction={
          <View style={styles.headerActions}>
            <View style={[styles.monthPill, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
              <Pressable
                onPress={() => overview.changeMonth(shiftMonthKey(overview.selectedMonthKey, -1))}
                hitSlop={6}
                accessibilityLabel="Previous month"
              >
                <ChevronLeft size={15} color={tokens.foreground} />
              </Pressable>
              <Text style={[styles.monthText, { color: tokens.foreground }]}>
                {formatMonthLabel(overview.selectedMonthKey)}
              </Text>
              <Pressable
                onPress={() => overview.changeMonth(shiftMonthKey(overview.selectedMonthKey, 1))}
                hitSlop={6}
                accessibilityLabel="Next month"
              >
                <ChevronRight size={15} color={tokens.foreground} />
              </Pressable>
            </View>

            <Pressable
              onPress={() => {
                void Haptics.selectionAsync().catch(() => undefined);
                togglePrivate();
              }}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={isPrivate ? 'Show amounts' : 'Hide amounts'}
              style={[styles.iconBtn, { backgroundColor: tokens.card, borderColor: tokens.border }]}
            >
              {isPrivate ? (
                <EyeOff size={16} color={tokens.foreground} />
              ) : (
                <Eye size={16} color={tokens.mutedForeground} />
              )}
            </Pressable>

            <Pressable
              onPress={openNewTransaction}
              accessibilityRole="button"
              accessibilityLabel="Add transaction"
              android_ripple={{ color: 'rgba(255,255,255,0.2)', borderless: true }}
              style={[styles.addBtn, { backgroundColor: tokens.primary }]}
            >
              <Plus size={18} color={tokens.primaryForeground} />
            </Pressable>

            <Pressable
              onPress={() => setActionsSheetVisible(true)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Finance quick actions"
              style={[styles.iconBtn, { backgroundColor: tokens.card, borderColor: tokens.border }]}
            >
              <MoreHorizontal size={16} color={tokens.foreground} />
            </Pressable>
          </View>
        }
      />

      <View style={[styles.tabBar, { borderBottomColor: tokens.border }]}>
        {HUB_TABS.map((tab) => {
          const active = activeTab === tab.key;
          const badge = tab.key === 'activity' ? needsReviewCount : 0;
          return (
            <Pressable
              key={tab.key}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => undefined);
                setActiveTab(tab.key);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={styles.tabItem}
            >
              <View style={styles.tabLabelRow}>
                <Text
                  style={[
                    styles.tabLabel,
                    {
                      color: active ? tokens.foreground : tokens.mutedForeground,
                      fontWeight: active ? '700' : '500',
                    },
                  ]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
                {badge > 0 ? (
                  <View style={[styles.tabBadge, { backgroundColor: `${tokens.warning}26` }]}>
                    <Text style={[styles.tabBadgeText, { color: tokens.warning }]}>{badge}</Text>
                  </View>
                ) : null}
              </View>
              {active ? (
                <View style={[styles.tabIndicator, { backgroundColor: tokens.primary }]} />
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {activeTab === 'activity' ? (
        <View style={styles.activityWrap}>
          <FinanceActivityTab
            selectedMonthKey={overview.selectedMonthKey}
            transactions={transactions}
            categories={overview.categories}
            accounts={overview.accounts}
            reviewFilterSignal={reviewFilterSignal}
            onSelectTransaction={openEditTransaction}
            onAddTransaction={openNewTransaction}
            refreshControl={refreshControl}
            bottomPadding={bottomPadding}
          />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPadding }]}
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
        >
          {activeTab === 'overview' ? (
            <FinanceOverviewTab
              selectedMonthKey={overview.selectedMonthKey}
              safeToSpend={overview.safeToSpend}
              monthlySummary={overview.monthlySummary}
              netWorth={overview.netWorth}
              upcomingObligations={upcoming30d}
              needsReviewCount={needsReviewCount}
              accounts={overview.accounts}
              categories={overview.categories}
              transactions={transactions}
              creditCardStatements={creditCardStatements}
              recentTransactions={overview.recentTransactions}
              onAddTransaction={openNewTransaction}
              onOpenBudgetSheet={() => setBudgetSheetVisible(true)}
              onSelectTransaction={openEditTransaction}
              onViewAllActivity={() => setActiveTab('activity')}
              onOpenAccountsTab={() => setActiveTab('accounts')}
              onOpenBillsTab={() => setActiveTab('trackers')}
              onReviewPending={handleOpenReviewInActivity}
              onOpenScanReceipt={() => {
                setSharedImageUris(undefined);
                setScannerVisible(true);
              }}
              onOpenWeeklyWrapped={() => setWrappedVisible(true)}
              onOpenSavingsTab={handleOpenSavingsTab}
              onOpenAddSavingsGoal={() => {
                setEditingSavingsGoal(null);
                setSavingsGoalSheetOpen(true);
              }}
              onEditSavingsGoal={(goal) => {
                setEditingSavingsGoal(goal);
                setSavingsGoalSheetOpen(true);
              }}
              onDepositSavingsGoal={(goal) => {
                setDepositDirection('deposit');
                setDepositGoal(goal);
              }}
              onWithdrawSavingsGoal={(goal) => {
                setDepositDirection('withdrawal');
                setDepositGoal(goal);
              }}
            />
          ) : null}

          {activeTab === 'accounts' ? (
            <FinanceAccountsTab
              accounts={overview.accounts}
              transactions={transactions}
              creditCardStatements={creditCardStatements}
              netWorth={overview.netWorth}
            />
          ) : null}

          {activeTab === 'trackers' ? (
            <FinanceTrackersTab
              selectedMonthKey={overview.selectedMonthKey}
              recurringBills={recurringBills}
              emiTrackers={emiTrackers}
              sipPlans={sipPlans}
              commitments={commitments}
              debtRecords={debtRecords}
              transactions={transactions}
              upcomingObligations={upcoming30d}
              onLogCommitmentPayment={openLogCommitmentPayment}
              onLogDebtPayment={openLogDebtPayment}
              filterSignal={trackerFilterSignal}
            />
          ) : null}
        </ScrollView>
      )}

      <FinanceQuickActionsSheet
        visible={actionsSheetVisible}
        onClose={() => setActionsSheetVisible(false)}
        onAddTransaction={openNewTransaction}
        onOpenReceiptScanner={() => setScannerVisible(true)}
        onOpenSmsImport={() => setSmsSheetVisible(true)}
        onOpenBudgetSheet={() => setBudgetSheetVisible(true)}
        onOpenAskAi={() => setAskAiVisible(true)}
      />

      <AddTransactionSheet
        visible={txSheetVisible}
        onClose={() => setTxSheetVisible(false)}
        editingTransaction={editingTx}
        defaultCommitmentId={defaultCommitmentId}
        defaultDebtId={defaultDebtId}
        onOpenSmsImport={() => {
          setTxSheetVisible(false);
          setSmsSheetVisible(true);
        }}
      />

      <MonthlyBudgetSheet
        visible={budgetSheetVisible}
        onClose={() => setBudgetSheetVisible(false)}
        monthKey={overview.selectedMonthKey}
      />

      <AskFinancesSheet
        visible={askAiVisible}
        onClose={() => setAskAiVisible(false)}
        selectedMonthKey={overview.selectedMonthKey}
        monthlySummary={overview.monthlySummary}
        netWorth={overview.netWorth}
      />

      <ReceiptCameraScanner
        visible={scannerVisible}
        initialImageUris={sharedImageUris}
        onClose={() => {
          setScannerVisible(false);
          setSharedImageUris(undefined);
        }}
      />

      <SmsImportSheet
        visible={smsSheetVisible}
        initialText={sharedText}
        onClose={() => {
          setSmsSheetVisible(false);
          setSharedText(null);
        }}
      />

      <WeeklyWrappedSheet
        visible={wrappedVisible}
        onClose={() => setWrappedVisible(false)}
      />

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
    </SafeAreaView>
  );
}

export default function FinanceTabScreen(): React.JSX.Element {
  return (
    <BiometricFinanceGate>
      <FinancePrivacyProvider>
        <FinanceScreenBody />
      </FinancePrivacyProvider>
    </BiometricFinanceGate>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  monthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 8,
    height: 34,
  },
  monthText: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: SPACING.pagePadding,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 6,
    paddingBottom: 10,
    position: 'relative',
  },
  tabLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tabLabel: {
    fontSize: 13,
  },
  tabBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: RADII.full,
  },
  tabBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  tabIndicator: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 0,
    height: 2,
    borderRadius: 2,
  },
  activityWrap: {
    flex: 1,
    paddingHorizontal: SPACING.pagePadding,
    paddingTop: SPACING.md,
  },
  scrollContent: {
    paddingHorizontal: SPACING.pagePadding,
    paddingTop: SPACING.md,
  },
});
