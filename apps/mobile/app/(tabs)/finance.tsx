import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react-native';
import type { FinanceTransaction } from '@habitflow/core';
import { useFinanceOverviewController, useFinanceStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useMobileApp } from '../../services/bootstrap';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, ScreenHeader } from '../../components/ui';
import { WorkspaceTabs } from '../../components/ui/WorkspaceTabs';
import { BiometricFinanceGate } from '../../components/security/BiometricFinanceGate';
import { SmsImportSheet } from '../../components/sms-capture/SmsImportSheet';
import {
  AddTransactionSheet,
  AskFinancesSheet,
  FinanceAccountsTab,
  FinanceActivityTab,
  FinanceOverviewTab,
  FinanceTrackersTab,
  MonthlyBudgetSheet,
  ReceiptCameraScanner,
  formatMonthLabel,
  shiftMonthKey,
} from '../../components/finance';

type FinanceHubTab = 'overview' | 'activity' | 'accounts' | 'trackers';

const HUB_TABS: Array<{ id: FinanceHubTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'activity', label: 'Activity' },
  { id: 'accounts', label: 'Accounts' },
  { id: 'trackers', label: 'Trackers' },
];

export default function FinanceTabScreen(): React.JSX.Element {
  const { tokens } = useAppTheme();
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top']}>
      <BiometricFinanceGate>
        <FinanceWorkspace />
      </BiometricFinanceGate>
    </SafeAreaView>
  );
}

function FinanceWorkspace(): React.JSX.Element {
  const router = useRouter();
  const { quickExpense } = useLocalSearchParams<{ quickExpense?: string }>();
  const { tokens } = useAppTheme();
  const { triggerSync } = useMobileApp();
  const overview = useFinanceOverviewController();

  const transactions = useFinanceStore((s) => s.transactions);
  const creditCardStatements = useFinanceStore((s) => s.creditCardStatements);
  const recurringBills = useFinanceStore((s) => s.financeRecurringBills);
  const emiTrackers = useFinanceStore((s) => s.emiTrackers);
  const sipPlans = useFinanceStore((s) => s.financeSipPlans);
  const commitments = useFinanceStore((s) => s.monthlyCommitments);
  const debtRecords = useFinanceStore((s) => s.debtRecords);

  const [activeTab, setActiveTab] = useState<FinanceHubTab>('overview');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [txSheetVisible, setTxSheetVisible] = useState(false);
  const [editingTx, setEditingTx] = useState<FinanceTransaction | null>(null);
  const [budgetSheetVisible, setBudgetSheetVisible] = useState(false);
  const [askAiVisible, setAskAiVisible] = useState(false);
  const [scannerVisible, setScannerVisible] = useState(false);
  const [smsSheetVisible, setSmsSheetVisible] = useState(false);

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
    setTxSheetVisible(true);
  }, []);

  const openEditTransaction = useCallback((tx: FinanceTransaction) => {
    setEditingTx(tx);
    setTxSheetVisible(true);
  }, []);

  useEffect(() => {
    if (quickExpense !== '1') return;
    openNewTransaction();
    router.setParams({ quickExpense: undefined });
  }, [openNewTransaction, quickExpense, router]);

  const refreshControl = (
    <RefreshControl
      refreshing={isRefreshing}
      onRefresh={() => void handleRefresh()}
      colors={[tokens.primary]}
      progressBackgroundColor={tokens.card}
    />
  );

  return (
    <>
        <ScreenHeader
          title="Finance"
          subtitle={`${overview.accounts.length} accounts · INR Ledger`}
          bordered={false}
          rightAction={
            <Button
              label="Add"
              accessibilityLabel="Add transaction"
              leftIcon={<Plus size={18} color={tokens.primaryForeground} />}
              onPress={openNewTransaction}
              style={styles.addBtn}
            />
          }
        />

        <View style={styles.periodWrap}>
          <View style={[styles.monthPill, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
            <Pressable
              onPress={() => overview.changeMonth(shiftMonthKey(overview.selectedMonthKey, -1))}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              android_ripple={{ color: tokens.accent }}
              style={styles.monthArrow}
            >
              <ChevronLeft size={20} color={tokens.foreground} />
            </Pressable>
            <Text accessibilityLiveRegion="polite" style={[styles.monthText, { color: tokens.foreground }]}>
              {formatMonthLabel(overview.selectedMonthKey)}
            </Text>
            <Pressable
              onPress={() => overview.changeMonth(shiftMonthKey(overview.selectedMonthKey, 1))}
              accessibilityRole="button"
              accessibilityLabel="Next month"
              android_ripple={{ color: tokens.accent }}
              style={styles.monthArrow}
            >
              <ChevronRight size={20} color={tokens.foreground} />
            </Pressable>
          </View>
        </View>

        <WorkspaceTabs label="Finance sections" items={HUB_TABS} selected={activeTab} onChange={setActiveTab} />

        {activeTab === 'activity' ? (
          <View style={styles.activityWrap}>
            <FinanceActivityTab
              selectedMonthKey={overview.selectedMonthKey}
              transactions={transactions}
              categories={overview.categories}
              accounts={overview.accounts}
              onSelectTransaction={openEditTransaction}
              onAddTransaction={openNewTransaction}
              refreshControl={refreshControl}
              bottomPadding={SPACING['2xl']}
            />
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            refreshControl={refreshControl}
          >
            {activeTab === 'overview' ? (
              <FinanceOverviewTab
                selectedMonthKey={overview.selectedMonthKey}
                safeToSpend={overview.safeToSpend}
                monthlySummary={overview.monthlySummary}
                accounts={overview.accounts}
                categories={overview.categories}
                transactions={transactions}
                creditCardStatements={creditCardStatements}
                recentTransactions={overview.recentTransactions}
                onAddTransaction={openNewTransaction}
                onOpenReceiptScanner={() => setScannerVisible(true)}
                onOpenSmsImport={() => setSmsSheetVisible(true)}
                onOpenAskAi={() => setAskAiVisible(true)}
                onOpenBudgetSheet={() => setBudgetSheetVisible(true)}
                onSelectTransaction={openEditTransaction}
                onViewAllActivity={() => setActiveTab('activity')}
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
              />
            ) : null}
          </ScrollView>
        )}

        <AddTransactionSheet
          visible={txSheetVisible}
          onClose={() => setTxSheetVisible(false)}
          editingTransaction={editingTx}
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
          onClose={() => setScannerVisible(false)}
        />

        <SmsImportSheet
          visible={smsSheetVisible}
          onClose={() => setSmsSheetVisible(false)}
        />
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  periodWrap: { paddingHorizontal: SPACING.pagePadding, paddingBottom: SPACING.sm },
  monthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: RADII.lg,
    overflow: 'hidden',
  },
  monthArrow: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  monthText: { flex: 1, textAlign: 'center', fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  addBtn: { minHeight: 48 },
  activityWrap: {
    flex: 1,
    paddingHorizontal: SPACING.pagePadding,
    paddingTop: SPACING.md,
  },
  scrollContent: {
    paddingHorizontal: SPACING.pagePadding,
    paddingTop: SPACING.md,
    paddingBottom: SPACING['2xl'],
  },
});
