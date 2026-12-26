'use client';

import React, { useCallback, useRef, useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  MessageSquareText,
  Camera,
  Sparkles,
  Eye,
  EyeOff,
  MoreHorizontal,
  BarChart3,
  Download,
  HelpCircle,
} from 'lucide-react';
import {
  useFinanceStore,
  getCurrentMonthKey,
} from '@/lib/stores/finance-store';
import { useGoalStore } from '@/lib/stores/goal-store';
import { consumeWebShareInbox } from '@/lib/finance/share-inbox';
import type { FinanceTransaction } from '@/lib/types';
import { OverviewTab } from './OverviewTab';
import type { TrackerCategory } from './TrackersTab';
import { useFeedback } from '@/hooks/use-feedback';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { isFitnessModuleEnabled } from '@/lib/workspace-modules';
import { useGamificationStore } from '@/lib/stores/gamification-store';
import { useAuth } from '@/providers/auth-provider';
import { GuidedTour, usePageTour, PAGE_TOURS } from '@/components/tour';
import { FinancePrivacyProvider, useFinancePrivacy } from './shared/FinancePrivacyContext';
import { toast } from 'sonner';

const TabSkeleton = () => (
  <div className="space-y-5">
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-7 h-56 rounded-2xl border border-border/60 bg-muted/40 animate-pulse" />
      <div className="lg:col-span-5 h-56 rounded-2xl border border-border/60 bg-muted/40 animate-pulse" />
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-6 h-48 rounded-2xl border border-border/60 bg-muted/40 animate-pulse" />
      <div className="lg:col-span-6 h-48 rounded-2xl border border-border/60 bg-muted/40 animate-pulse" />
    </div>
  </div>
);

const ActivityTab = dynamic(
  () => import('./ActivityTab').then((m) => ({ default: m.ActivityTab })),
  { ssr: false, loading: TabSkeleton }
);
const TrackersTab = dynamic(
  () => import('./TrackersTab').then((m) => ({ default: m.TrackersTab })),
  { ssr: false, loading: TabSkeleton }
);
const AccountsTab = dynamic(
  () => import('./AccountsTab').then((m) => ({ default: m.AccountsTab })),
  { ssr: false, loading: TabSkeleton }
);
const AddTransactionModal = dynamic(
  () => import('./AddTransactionModal').then((m) => ({ default: m.AddTransactionModal })),
  { ssr: false }
);
const MonthlyBudgetModal = dynamic(
  () => import('./MonthlyBudgetModal').then((m) => ({ default: m.MonthlyBudgetModal })),
  { ssr: false }
);
const SmsImportModal = dynamic(
  () => import('./SmsImportModal').then((m) => ({ default: m.SmsImportModal })),
  { ssr: false }
);
const AskFinancesDrawer = dynamic(
  () => import('./AskFinancesDrawer').then((m) => ({ default: m.AskFinancesDrawer })),
  { ssr: false }
);
const BatchReceiptReviewModal = dynamic(
  () => import('./BatchReceiptReviewModal').then((m) => ({ default: m.BatchReceiptReviewModal })),
  { ssr: false }
);
const WeeklyWrappedModal = dynamic(
  () => import('./wrapped/WeeklyWrappedModal').then((m) => ({ default: m.WeeklyWrappedModal })),
  { ssr: false }
);

type ActiveTab = 'overview' | 'activity' | 'trackers' | 'accounts';

function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const date = new Date(parseInt(yStr, 10), parseInt(mStr, 10) - 1 + deltaMonths, 1);
  return getCurrentMonthKey(date);
}

function formatMonthDisplay(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const date = new Date(parseInt(yStr, 10), parseInt(mStr, 10) - 1, 1);
  return date.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

const VALID_FINANCE_TABS = new Set<ActiveTab>(['overview', 'activity', 'trackers', 'accounts']);
const FINANCE_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'activity', label: 'Activity' },
  { id: 'trackers', label: 'Bills & Plans' },
  { id: 'accounts', label: 'Accounts' },
] as const;

function consumeParamFlag(params: URLSearchParams, key: string, onTrigger: () => void): boolean {
  if (params.get(key) !== '1') return false;
  onTrigger();
  params.delete(key);
  return true;
}

function consumeSmsDeepLink(params: URLSearchParams, onSmsText: (text: string) => void): boolean {
  const incoming = params.get('sms') || params.get('text');
  if (!incoming?.trim()) return false;
  onSmsText(incoming);
  ['sms', 'text', 'title', 'url'].forEach((k) => params.delete(k));
  return true;
}

function consumeTabDeepLink(params: URLSearchParams, onTab: (tab: ActiveTab) => void): boolean {
  const tabParam = params.get('tab') as ActiveTab | null;
  if (!tabParam || !VALID_FINANCE_TABS.has(tabParam)) return false;
  onTab(tabParam);
  params.delete('tab');
  return true;
}

function applyFinanceDeepLinks(callbacks: {
  onSmsText: (text: string) => void;
  onTab: (tab: ActiveTab) => void;
  onAskAi: () => void;
  onAddTx: () => void;
}): { hasShared: boolean; hasShareFallback: boolean } {
  const params = new URLSearchParams(window.location.search);
  const hasShared = params.get('shared') === '1';
  const hasShareFallback = params.get('share_fallback') === '1';
  if (hasShared) params.delete('shared');
  if (hasShareFallback) params.delete('share_fallback');

  const mutated = [
    hasShared,
    hasShareFallback,
    consumeSmsDeepLink(params, callbacks.onSmsText),
    consumeTabDeepLink(params, callbacks.onTab),
    consumeParamFlag(params, 'ask', callbacks.onAskAi),
    consumeParamFlag(params, 'add', callbacks.onAddTx),
  ].some(Boolean);

  if (mutated) {
    const nextSearch = params.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`);
  }
  return { hasShared, hasShareFallback };
}

function FinanceTabBar(props: {
  activeTab: ActiveTab;
  needsReviewCount: number;
  onSelectTab: (tab: ActiveTab) => void;
}) {
  const { activeTab, needsReviewCount, onSelectTab } = props;
  return (
    <nav
      role="tablist"
      aria-label="Finance sections"
      className="flex items-center gap-6 sm:gap-7 border-b border-border/80 overflow-x-auto scrollbar-hide tour-finance-tabs"
    >
      {FINANCE_TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        const badge = tab.id === 'activity' ? needsReviewCount : 0;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelectTab(tab.id)}
            className={`relative pb-3 pt-1 text-sm whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors tour-finance-${tab.id} ${
              isActive
                ? 'text-foreground font-semibold'
                : 'text-muted-foreground font-medium hover:text-foreground'
            }`}
          >
            <span>{tab.label}</span>
            {badge > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-semibold tabular-nums leading-none">
                {badge}
              </span>
            )}
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute left-0 right-0 bottom-0 h-0.5 rounded-full bg-primary"
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}

function FinanceHeaderBar(props: {
  selectedMonth: string;
  isFitnessEnabled: boolean;
  onShiftMonth: (delta: number) => void;
  onOpenAskAi: () => void;
  onStartTour: () => void;
  onOpenSms: () => void;
  onOpenBatchScan: () => void;
  onOpenWrapped: () => void;
  onOpenBudget: () => void;
  onOpenNewTx: () => void;
  onOpenAnalytics: () => void;
  onExportCsv: () => void;
}) {
  const { isPrivate, togglePrivate } = useFinancePrivacy();
  const askLabel = props.isFitnessEnabled ? 'Ask Life OS' : 'Ask Finances';

  return (
    <header data-domain="finance" className="flex items-center justify-between gap-2 sm:gap-4">
      <div className="flex items-center gap-2 sm:gap-4 min-w-0">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground leading-tight truncate">
          Finance
        </h1>

        <div className="inline-flex items-center rounded-xl border border-border/80 bg-card/70 p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => props.onShiftMonth(-1)}
            className="h-8 w-7 sm:w-8 flex items-center justify-center rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-1.5 sm:px-2 text-xs sm:text-sm font-medium text-foreground min-w-[74px] sm:min-w-[84px] text-center whitespace-nowrap tabular-nums">
            {formatMonthDisplay(props.selectedMonth)}
          </span>
          <button
            type="button"
            onClick={() => props.onShiftMonth(1)}
            className="h-8 w-7 sm:w-8 flex items-center justify-center rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Next month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={togglePrivate}
          aria-pressed={isPrivate}
          aria-label={isPrivate ? 'Show amounts' : 'Hide amounts (Private mode)'}
          title={isPrivate ? 'Show balances' : 'Private mode (mask ₹)'}
          className="h-9 w-9 rounded-xl text-muted-foreground hover:text-foreground"
        >
          {isPrivate ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={props.onOpenAskAi}
          aria-label={askLabel}
          title={askLabel}
          className="hidden sm:inline-flex h-9 w-9 rounded-xl text-muted-foreground hover:text-primary"
        >
          <Sparkles className="w-4 h-4" />
        </Button>

        <div className="inline-flex items-center overflow-hidden rounded-[var(--radius-control)] bg-primary text-primary-foreground shadow-xs tour-finance-sms">
          <Button
            type="button"
            size="sm"
            onClick={props.onOpenNewTx}
            className="h-9 pl-3 pr-2.5 !rounded-none !shadow-none gap-1.5 whitespace-nowrap text-xs sm:text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="sm"
                aria-label="More add and budget options"
                className="h-9 px-2 !rounded-none !shadow-none border-l border-primary-foreground/20"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded-xl">
              <DropdownMenuItem onClick={props.onOpenNewTx} className="gap-2 py-2">
                <Plus className="w-4 h-4" />
                <span>Add Transaction</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={props.onOpenSms} className="gap-2 py-2">
                <MessageSquareText className="w-4 h-4" />
                <span>Import SMS</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={props.onOpenBatchScan} className="gap-2 py-2">
                <Camera className="w-4 h-4" />
                <span>Scan Screenshot</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={props.onOpenBudget} className="gap-2 py-2">
                <SlidersHorizontal className="w-4 h-4" />
                <span>Monthly Budgets</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="More finance actions"
              className="h-9 w-9 rounded-xl border-border/80 text-muted-foreground hover:text-foreground"
            >
              <MoreHorizontal className="w-4 h-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48 rounded-xl">
            <DropdownMenuItem onClick={props.onOpenAskAi} className="sm:hidden gap-2 py-2">
              <Sparkles className="w-4 h-4 text-primary" />
              <span>{askLabel}</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={props.onOpenWrapped} className="gap-2 py-2">
              <Sparkles className="w-4 h-4 text-emerald-500" />
              <span>Weekly Wrapped</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={props.onOpenAnalytics} className="gap-2 py-2">
              <BarChart3 className="w-4 h-4" />
              <span>Deep Analytics</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={props.onExportCsv} className="gap-2 py-2">
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={props.onStartTour} className="gap-2 py-2">
              <HelpCircle className="w-4 h-4" />
              <span>Guided Tour</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

function FinanceTabPanel(props: {
  activeTab: ActiveTab;
  trackerCategory: TrackerCategory;
  isLoading: boolean;
  onEditTransaction: (tx: FinanceTransaction) => void;
  onOpenBudgetModal: (categoryId?: string) => void;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenSavingsTab: () => void;
  onOpenAddTransaction: () => void;
  onOpenBatchScan: () => void;
  onOpenWeeklyWrapped: () => void;
  onOpenSmsImport: () => void;
  onLogOffsetExpense: (commitmentId: string) => void;
}) {
  if (props.isLoading) return <TabSkeleton />;
  return (
    <div>
      {props.activeTab === 'overview' && (
        <OverviewTab
          onEditTransaction={props.onEditTransaction}
          onOpenBudgetModal={props.onOpenBudgetModal}
          onOpenTrackersTab={() => props.onSelectTab('trackers')}
          onOpenSavingsTab={props.onOpenSavingsTab}
          onOpenAccountsTab={() => props.onSelectTab('accounts')}
          onOpenActivityTab={() => props.onSelectTab('activity')}
          onOpenAddTransaction={props.onOpenAddTransaction}
          onOpenBatchScan={props.onOpenBatchScan}
          onOpenWeeklyWrapped={props.onOpenWeeklyWrapped}
        />
      )}
      {props.activeTab === 'activity' && (
        <ActivityTab
          onEditTransaction={props.onEditTransaction}
          onOpenAddTransaction={props.onOpenAddTransaction}
          onOpenSmsImport={props.onOpenSmsImport}
        />
      )}
      {props.activeTab === 'trackers' && (
        <TrackersTab
          onLogOffsetExpense={props.onLogOffsetExpense}
          initialCategory={props.trackerCategory}
        />
      )}
      {props.activeTab === 'accounts' && <AccountsTab onOpenBudgetModal={props.onOpenBudgetModal} />}
    </div>
  );
}

function FinancePageModals(props: {
  isAddTxModalOpen: boolean;
  setIsAddTxModalOpen: (open: boolean) => void;
  editingTx: FinanceTransaction | null;
  defaultCommitmentId: string | null;
  onOpenSmsFromTxModal: () => void;
  isBudgetModalOpen: boolean;
  setIsBudgetModalOpen: (open: boolean) => void;
  focusCategoryId: string | null;
  isSmsModalOpen: boolean;
  setIsSmsModalOpen: (open: boolean) => void;
  sharedSmsText: string | null;
  isBatchScanOpen: boolean;
  setIsBatchScanOpen: (open: boolean) => void;
  sharedFiles: File[];
  onClearSharedFiles: () => void;
  isWeeklyWrappedOpen: boolean;
  setIsWeeklyWrappedOpen: (open: boolean) => void;
  isAskAiOpen: boolean;
  setIsAskAiOpen: (open: boolean) => void;
  userId?: string;
}) {
  return (
    <>
      {props.isAddTxModalOpen && (
        <AddTransactionModal
          open={props.isAddTxModalOpen}
          onOpenChange={props.setIsAddTxModalOpen}
          editingTransaction={props.editingTx}
          defaultCommitmentId={props.defaultCommitmentId}
          onOpenSmsImport={props.onOpenSmsFromTxModal}
        />
      )}
      {props.isBudgetModalOpen && (
        <MonthlyBudgetModal open={props.isBudgetModalOpen} onOpenChange={props.setIsBudgetModalOpen} focusCategoryId={props.focusCategoryId} />
      )}
      {props.isSmsModalOpen && (
        <SmsImportModal open={props.isSmsModalOpen} onOpenChange={props.setIsSmsModalOpen} initialText={props.sharedSmsText} />
      )}
      {props.isBatchScanOpen && (
        <BatchReceiptReviewModal
          open={props.isBatchScanOpen}
          onOpenChange={(open) => {
            props.setIsBatchScanOpen(open);
            if (!open) props.onClearSharedFiles();
          }}
          initialFiles={props.sharedFiles}
        />
      )}
      {props.isWeeklyWrappedOpen && (
        <WeeklyWrappedModal
          open={props.isWeeklyWrappedOpen}
          onOpenChange={props.setIsWeeklyWrappedOpen}
        />
      )}
      {props.isAskAiOpen && (
        <AskFinancesDrawer open={props.isAskAiOpen} onOpenChange={props.setIsAskAiOpen} userId={props.userId} />
      )}
    </>
  );
}

function useFinancePageController() {
  const isFitnessEnabled = isFitnessModuleEnabled(useGamificationStore((s) => s.settings));
  const isLoading = useFinanceStore((s) => s.isLoading);
  const selectedMonth = useFinanceStore((s) => s.selectedMonth);
  const setSelectedMonth = useFinanceStore((s) => s.setSelectedMonth);
  const loadFinanceData = useFinanceStore((s) => s.loadFinanceData);
  const loadGoals = useGoalStore((s) => s.loadGoals);
  const getMonthlySummary = useFinanceStore((s) => s.getMonthlySummary);
  const exportTransactionsCsv = useFinanceStore((s) => s.exportTransactionsCsv);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [trackerCategory, setTrackerCategory] = useState<TrackerCategory>('all');
  const feedback = useFeedback();
  const [isAddTxModalOpen, setIsAddTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<FinanceTransaction | null>(null);
  const [defaultCommitmentId, setDefaultCommitmentId] = useState<string | null>(null);
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [focusCategoryId, setFocusCategoryId] = useState<string | null>(null);
  const { user } = useAuth();
  const [isSmsModalOpen, setIsSmsModalOpen] = useState(false);
  const [sharedSmsText, setSharedSmsText] = useState<string | null>(null);
  const [isBatchScanOpen, setIsBatchScanOpen] = useState(false);
  const [sharedFiles, setSharedFiles] = useState<File[]>([]);
  const [isWeeklyWrappedOpen, setIsWeeklyWrappedOpen] = useState(false);
  const [isAskAiOpen, setIsAskAiOpen] = useState(false);
  const handledShareRef = useRef(false);

  useEffect(() => {
    loadFinanceData(user?.id, false);
    loadGoals();
  }, [loadFinanceData, loadGoals, user?.id]);

  useEffect(() => {
    if (isLoading || typeof window === 'undefined') return;
    const { hasShared, hasShareFallback } = applyFinanceDeepLinks({
      onSmsText: (text) => {
        setSharedSmsText(text);
        setIsSmsModalOpen(true);
      },
      onTab: setActiveTab,
      onAskAi: () => setIsAskAiOpen(true),
      onAddTx: () => setIsAddTxModalOpen(true),
    });

    if (hasShareFallback) {
      toast.info('Paste your SMS or upload your screenshot to log it.');
    }

    if (hasShared && !handledShareRef.current) {
      handledShareRef.current = true;
      void consumeWebShareInbox().then((payload) => {
        if (!payload) return;
        if (payload.files.length > 0) {
          setSharedFiles(payload.files);
          setIsBatchScanOpen(true);
        } else if (payload.text.trim()) {
          setSharedSmsText(payload.text);
          setIsSmsModalOpen(true);
        }
      });
    }
  }, [isLoading]);

  const handleOpenNewTx = useCallback(() => {
    setEditingTx(null);
    setDefaultCommitmentId(null);
    setIsAddTxModalOpen(true);
  }, []);

  useEffect(() => {
    window.addEventListener('open-finance-add-entry', handleOpenNewTx);
    return () => window.removeEventListener('open-finance-add-entry', handleOpenNewTx);
  }, [handleOpenNewTx]);

  const handleOpenOffsetForCommitment = (commitmentId: string) => {
    setEditingTx(null);
    setDefaultCommitmentId(commitmentId);
    setIsAddTxModalOpen(true);
  };

  const handleOpenEditTx = useCallback((tx: FinanceTransaction) => {
    setDefaultCommitmentId(null);
    setEditingTx(tx);
    setIsAddTxModalOpen(true);
  }, []);

  const handleOpenBudgetModal = (categoryId?: string) => {
    setFocusCategoryId(categoryId || null);
    setIsBudgetModalOpen(true);
  };

  const openSmsModal = () => {
    setSharedSmsText(null);
    setIsSmsModalOpen(true);
  };

  const openBatchScanModal = () => {
    setSharedFiles([]);
    setIsBatchScanOpen(true);
  };

  const handleOpenSavingsTab = () => {
    setTrackerCategory('savings');
    setActiveTab('trackers');
  };

  const handleExportCsv = () => {
    const csv = exportTransactionsCsv(selectedMonth);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `habitflow-finance-${selectedMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${selectedMonth} statement CSV`);
  };

  return {
    isFitnessEnabled,
    isLoading,
    selectedMonth,
    setSelectedMonth,
    summary: getMonthlySummary(selectedMonth),
    activeTab,
    setActiveTab,
    trackerCategory,
    setTrackerCategory,
    feedback,
    isAddTxModalOpen,
    setIsAddTxModalOpen,
    editingTx,
    defaultCommitmentId,
    isBudgetModalOpen,
    setIsBudgetModalOpen,
    focusCategoryId,
    userId: user?.id,
    isSmsModalOpen,
    setIsSmsModalOpen,
    sharedSmsText,
    isBatchScanOpen,
    setIsBatchScanOpen,
    sharedFiles,
    setSharedFiles,
    isWeeklyWrappedOpen,
    setIsWeeklyWrappedOpen,
    isAskAiOpen,
    setIsAskAiOpen,
    handleOpenNewTx,
    handleOpenOffsetForCommitment,
    handleOpenEditTx,
    handleOpenBudgetModal,
    openSmsModal,
    openBatchScanModal,
    handleOpenSavingsTab,
    handleExportCsv,
  };
}

export function FinancePageContent() {
  const c = useFinancePageController();
  const router = useRouter();
  const { isOpen: isTourOpen, startTour, closeTour, completeTour } = usePageTour('finance');

  return (
    <FinancePrivacyProvider>
      <div data-domain="finance" className="container max-w-6xl mx-auto overflow-x-hidden px-4 sm:px-6 pt-5 pb-24 md:py-7 md:pb-12 space-y-6">
        <FinanceHeaderBar
          selectedMonth={c.selectedMonth}
          isFitnessEnabled={c.isFitnessEnabled}
          onShiftMonth={(delta) => {
            c.feedback.tap();
            c.setSelectedMonth(shiftMonthKey(c.selectedMonth, delta));
          }}
          onOpenAskAi={() => c.setIsAskAiOpen(true)}
          onStartTour={startTour}
          onOpenSms={c.openSmsModal}
          onOpenBatchScan={c.openBatchScanModal}
          onOpenWrapped={() => c.setIsWeeklyWrappedOpen(true)}
          onOpenBudget={() => c.handleOpenBudgetModal()}
          onOpenNewTx={c.handleOpenNewTx}
          onOpenAnalytics={() => router.push('/analytics?tab=finance')}
          onExportCsv={c.handleExportCsv}
        />

        <FinanceTabBar
          activeTab={c.activeTab}
          needsReviewCount={c.summary.needsReviewCount || 0}
          onSelectTab={(tab) => {
            c.feedback.tap();
            if (tab === 'trackers') c.setTrackerCategory('all');
            c.setActiveTab(tab);
          }}
        />

        <FinanceTabPanel
          activeTab={c.activeTab}
          trackerCategory={c.trackerCategory}
          isLoading={c.isLoading}
          onEditTransaction={c.handleOpenEditTx}
          onOpenBudgetModal={c.handleOpenBudgetModal}
          onSelectTab={c.setActiveTab}
          onOpenSavingsTab={c.handleOpenSavingsTab}
          onOpenAddTransaction={c.handleOpenNewTx}
          onOpenBatchScan={c.openBatchScanModal}
          onOpenWeeklyWrapped={() => c.setIsWeeklyWrappedOpen(true)}
          onOpenSmsImport={c.openSmsModal}
          onLogOffsetExpense={c.handleOpenOffsetForCommitment}
        />

        <FinancePageModals
          isAddTxModalOpen={c.isAddTxModalOpen}
          setIsAddTxModalOpen={c.setIsAddTxModalOpen}
          editingTx={c.editingTx}
          defaultCommitmentId={c.defaultCommitmentId}
          onOpenSmsFromTxModal={() => {
            c.setIsAddTxModalOpen(false);
            c.openSmsModal();
          }}
          isBudgetModalOpen={c.isBudgetModalOpen}
          setIsBudgetModalOpen={c.setIsBudgetModalOpen}
          focusCategoryId={c.focusCategoryId}
          isSmsModalOpen={c.isSmsModalOpen}
          setIsSmsModalOpen={c.setIsSmsModalOpen}
          sharedSmsText={c.sharedSmsText}
          isBatchScanOpen={c.isBatchScanOpen}
          setIsBatchScanOpen={c.setIsBatchScanOpen}
          sharedFiles={c.sharedFiles}
          onClearSharedFiles={() => c.setSharedFiles([])}
          isWeeklyWrappedOpen={c.isWeeklyWrappedOpen}
          setIsWeeklyWrappedOpen={c.setIsWeeklyWrappedOpen}
          isAskAiOpen={c.isAskAiOpen}
          setIsAskAiOpen={c.setIsAskAiOpen}
          userId={c.userId}
        />

        <GuidedTour {...PAGE_TOURS.finance} isOpen={isTourOpen} onClose={closeTour} onComplete={completeTour} />
      </div>
    </FinancePrivacyProvider>
  );
}
