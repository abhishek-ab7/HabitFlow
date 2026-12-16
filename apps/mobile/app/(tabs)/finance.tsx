import React, { useCallback, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react-native';
import type { FinanceTransaction } from '@habitflow/core';
import { useFinanceOverviewController, useFinanceStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useMobileApp } from '../../services/bootstrap';
import { useAppTheme } from '../../theme/ThemeProvider';
import { AmbientCanvas, Chip, ScreenHeader } from '../../components/ui';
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

const HUB_TABS: Array<{ key: FinanceHubTab; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'activity', label: 'Activity' },
  { key: 'accounts', label: 'Accounts' },
  { key: 'trackers', label: 'Trackers' },
];

export default function FinanceTabScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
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
    <BiometricFinanceGate>
      <AmbientCanvas domain="finance">
        <SafeAreaView style={styles.safe} edges={['top']}>
          <ScreenHeader
            title="Finance"
            domain="finance"
            subtitle={`${overview.accounts.length} accounts · INR Ledger`}
          bordered={false}
          rightAction={
            <View style={styles.headerActions}>
              <View style={[styles.monthPill, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
                <Pressable
                  onPress={() => overview.changeMonth(shiftMonthKey(overview.selectedMonthKey, -1))}
                  hitSlop={6}
                  accessibilityLabel="Previous month"
                >
                  <ChevronLeft size={16} color={tokens.foreground} />
                </Pressable>
                <Text style={[styles.monthText, { color: tokens.foreground }]}>
                  {formatMonthLabel(overview.selectedMonthKey)}
                </Text>
                <Pressable
                  onPress={() => overview.changeMonth(shiftMonthKey(overview.selectedMonthKey, 1))}
                  hitSlop={6}
                  accessibilityLabel="Next month"
                >
                  <ChevronRight size={16} color={tokens.foreground} />
                </Pressable>
              </View>

              <Pressable
                onPress={openNewTransaction}
                accessibilityRole="button"
                accessibilityLabel="Add transaction"
                android_ripple={{ color: 'rgba(255,255,255,0.2)', borderless: true }}
                style={[styles.addBtn, { backgroundColor: tokens.primary }]}
              >
                <Plus size={18} color={tokens.primaryForeground} />
              </Pressable>
            </View>
          }
        />

        <View style={[styles.tabBar, { borderBottomColor: tokens.border }]}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabRow}
          >
            {HUB_TABS.map((tab) => (
              <Chip
                key={tab.key}
                label={tab.label}
                selected={activeTab === tab.key}
                onPress={() => setActiveTab(tab.key)}
              />
            ))}
          </ScrollView>
        </View>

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
        </SafeAreaView>
      </AmbientCanvas>
    </BiometricFinanceGate>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  monthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 10,
    height: 36,
  },
  monthText: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  addBtn: {
    width: 36,
    height: 36,
    borderRadius: RADII.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    borderBottomWidth: 1,
    paddingBottom: SPACING.sm,
  },
  tabRow: {
    paddingHorizontal: SPACING.pagePadding,
    gap: SPACING.xs + 2,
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
