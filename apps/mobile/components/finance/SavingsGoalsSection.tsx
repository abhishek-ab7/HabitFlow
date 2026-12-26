import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Pencil,
  PiggyBank,
  Plus,
  Star,
} from 'lucide-react-native';
import {
  computeSavingsGoalProgress,
  getIstIsoDate,
  type Goal,
  type SavingsGoalProgress,
} from '@habitflow/core';
import { useFinanceStore, useGoalStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, EmptyState, ProgressBar, SectionHeader } from '../ui';
import { FinanceAmount } from './shared/FinancePrivacyContext';

export interface SavingsGoalsSectionProps {
  variant?: 'section' | 'overview';
  onAddGoal: () => void;
  onEditGoal: (goal: Goal) => void;
  onDeposit: (goal: Goal) => void;
  onWithdraw: (goal: Goal) => void;
  onOpenSavingsTab?: () => void;
}

interface GoalWithProgress {
  goal: Goal;
  progress: SavingsGoalProgress;
}

function isActiveFinanceSavingsGoal(goal: Goal): boolean {
  const maybeDeleted = (goal as { deletedAt?: string | null }).deletedAt;
  return (
    !goal.archived &&
    !maybeDeleted &&
    goal.areaOfLife === 'finance' &&
    goal.financialLink?.type === 'savings_target'
  );
}

function StatusPill({
  progress,
}: {
  progress: SavingsGoalProgress;
}): React.JSX.Element {
  const { tokens } = useAppTheme();
  const label = progress.isCompleted
    ? 'Completed'
    : progress.isOverdue
      ? 'Overdue'
      : progress.isOnTrack
        ? 'On track'
        : 'Behind pace';
  const color = progress.isCompleted
    ? tokens.success
    : progress.isOverdue
      ? tokens.destructive
      : progress.isOnTrack
        ? tokens.primary
        : tokens.warning;

  return (
    <View
      style={[
        styles.statusPill,
        { backgroundColor: `${color}18`, borderColor: `${color}45` },
      ]}
    >
      <Text style={[styles.statusPillText, { color }]}>{label}</Text>
    </View>
  );
}

export function SavingsGoalsSection({
  variant = 'section',
  onAddGoal,
  onEditGoal,
  onDeposit,
  onWithdraw,
  onOpenSavingsTab,
}: SavingsGoalsSectionProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const todayIso = getIstIsoDate();

  const goals = useGoalStore((s) => s.goals);
  const accounts = useFinanceStore((s) => s.accounts);
  const sipPlans = useFinanceStore((s) => s.financeSipPlans);
  const transactions = useFinanceStore((s) => s.transactions);

  const [expandedLogsMap, setExpandedLogsMap] = useState<Record<string, boolean>>({});

  const items = useMemo<GoalWithProgress[]>(() => {
    return goals
      .filter(isActiveFinanceSavingsGoal)
      .map((goal) => ({
        goal,
        progress: computeSavingsGoalProgress(goal, {
          accounts,
          sipPlans,
          transactions,
          todayIso,
        }),
      }))
      .sort((a, b) => {
        if (a.progress.isCompleted !== b.progress.isCompleted) {
          return a.progress.isCompleted ? 1 : -1;
        }
        if (a.goal.isFocus !== b.goal.isFocus) {
          return a.goal.isFocus ? -1 : 1;
        }
        return b.progress.progressPct - a.progress.progressPct;
      });
  }, [goals, accounts, sipPlans, transactions, todayIso]);

  if (variant === 'overview') {
    const activeItems = items.filter((item) => !item.progress.isCompleted);
    const previewItems = (activeItems.length > 0 ? activeItems : items).slice(0, 3);

    return (
      <Card surface="card" domain="finance" style={styles.overviewCard}>
        <SectionHeader
          title="Savings Goals"
          subtitle={
            items.length > 0
              ? `${activeItems.length} active · ${items.length - activeItems.length} completed`
              : 'Targets & deposits'
          }
          action={
            onOpenSavingsTab ? (
              <Pressable onPress={onOpenSavingsTab} hitSlop={8} style={styles.linkRow}>
                <Text style={[styles.actionLink, { color: tokens.mutedForeground }]}>
                  {items.length > 0 ? 'Manage' : 'Open'}
                </Text>
                <ArrowRight size={13} color={tokens.mutedForeground} />
              </Pressable>
            ) : null
          }
        />

        {previewItems.length === 0 ? (
          <Pressable onPress={onAddGoal} style={styles.emptyOverviewRow}>
            <Text style={[styles.emptyOverviewText, { color: tokens.mutedForeground }]}>
              No savings targets yet.{' '}
              <Text style={{ color: tokens.primary, fontWeight: '700' }}>Create goal →</Text>
            </Text>
          </Pressable>
        ) : (
          <View style={styles.overviewList}>
            {previewItems.map(({ goal, progress }, idx) => {
              const barTone = progress.isCompleted
                ? 'success'
                : progress.isOverdue
                  ? 'destructive'
                  : progress.isOnTrack
                    ? 'primary'
                    : 'warning';
              return (
                <View
                  key={goal.id}
                  style={[
                    styles.overviewItem,
                    idx > 0
                      ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.border }
                      : null,
                  ]}
                >
                  <View style={styles.overviewTopRow}>
                    <Pressable
                      onPress={() => onEditGoal(goal)}
                      style={styles.overviewTitleWrap}
                    >
                      <Text
                        style={[styles.overviewTitle, { color: tokens.foreground }]}
                        numberOfLines={1}
                      >
                        {goal.title}
                      </Text>
                      <Text style={[styles.overviewAmounts, { color: tokens.mutedForeground }]}>
                        <FinanceAmount
                          value={progress.currentAmount}
                          style={{ color: tokens.foreground, fontWeight: '700' }}
                        />{' '}
                        / <FinanceAmount value={progress.targetAmount} />
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => onDeposit(goal)}
                      hitSlop={6}
                      style={[
                        styles.miniDepositBtn,
                        { backgroundColor: `${tokens.primary}18`, borderColor: `${tokens.primary}40` },
                      ]}
                    >
                      <Plus size={12} color={tokens.primary} />
                      <Text style={[styles.miniDepositText, { color: tokens.primary }]}>
                        Deposit
                      </Text>
                    </Pressable>
                  </View>
                  <ProgressBar
                    progress={progress.progressPct}
                    tone={barTone}
                    height={6}
                    showPercentage
                  />
                </View>
              );
            })}
          </View>
        )}
      </Card>
    );
  }

  return (
    <View style={styles.sectionStack}>
      <View style={styles.sectionToolbar}>
        <Text style={[styles.toolbarSummary, { color: tokens.mutedForeground }]}>
          {items.length} {items.length === 1 ? 'savings target' : 'savings targets'}
        </Text>
        <Button
          label="New Goal"
          size="sm"
          variant="secondary"
          leftIcon={<Plus size={14} color={tokens.foreground} />}
          onPress={onAddGoal}
        />
      </View>

      {items.length === 0 ? (
        <EmptyState
          icon={<PiggyBank size={26} color={tokens.primary} />}
          title="No savings goals yet"
          subtitle="Create a target for your emergency fund, travel, or big purchase and log deposits directly."
          ctaLabel="+ Add Savings Goal"
          onCtaPress={onAddGoal}
        />
      ) : (
        items.map(({ goal, progress }) => {
          const barTone = progress.isCompleted
            ? 'success'
            : progress.isOverdue
              ? 'destructive'
              : progress.isOnTrack
                ? 'primary'
                : 'warning';
          const logsExpanded = Boolean(expandedLogsMap[goal.id]);

          return (
            <Card key={goal.id} style={styles.goalCard}>
              <View style={styles.goalHeaderRow}>
                <View style={styles.goalTitleBlock}>
                  <View style={styles.goalTitleLine}>
                    {goal.isFocus ? (
                      <Star size={13} color={tokens.warning} fill={tokens.warning} />
                    ) : null}
                    <Text
                      style={[styles.goalTitle, { color: tokens.foreground }]}
                      numberOfLines={1}
                    >
                      {goal.title}
                    </Text>
                    <StatusPill progress={progress} />
                  </View>
                  <Text style={[styles.goalSub, { color: tokens.mutedForeground }]}>
                    {progress.isCompleted
                      ? 'Target reached'
                      : progress.isOverdue
                        ? `Target date passed (${goal.deadline.slice(0, 10)})`
                        : `${progress.daysRemaining}d left · due ${goal.deadline.slice(0, 10)}`}
                  </Text>
                </View>

                <Pressable
                  onPress={() => onEditGoal(goal)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${goal.title}`}
                >
                  <Pencil size={15} color={tokens.primary} />
                </Pressable>
              </View>

              <View style={styles.amountHeroRow}>
                <FinanceAmount
                  value={progress.currentAmount}
                  style={[styles.currentAmount, { color: tokens.foreground }]}
                />
                <Text style={[styles.targetText, { color: tokens.mutedForeground }]}>
                  of <FinanceAmount value={progress.targetAmount} />
                </Text>
              </View>

              <ProgressBar
                progress={progress.progressPct}
                tone={barTone}
                height={7}
                label={
                  progress.remainingAmount > 0 ? 'Remaining to target' : 'Goal funded'
                }
                showPercentage
              />

              <View style={styles.metricsRow}>
                <View style={styles.metricCell}>
                  <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>
                    Remaining
                  </Text>
                  <FinanceAmount
                    value={progress.remainingAmount}
                    style={[styles.metricVal, { color: tokens.foreground }]}
                  />
                </View>
                <View style={styles.metricCell}>
                  <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>
                    Required Pace
                  </Text>
                  {progress.isCompleted ? (
                    <View style={styles.doneInline}>
                      <CheckCircle2 size={13} color={tokens.success} />
                      <Text style={[styles.metricVal, { color: tokens.success }]}>Done</Text>
                    </View>
                  ) : (
                    <FinanceAmount
                      value={progress.requiredMonthlyPace}
                      suffix="/mo"
                      style={[styles.metricVal, { color: tokens.foreground }]}
                    />
                  )}
                </View>
                <View style={styles.metricCell}>
                  <Text style={[styles.metricLabel, { color: tokens.mutedForeground }]}>
                    Contributions
                  </Text>
                  <FinanceAmount
                    value={progress.netDepositContributions}
                    prefix={progress.netDepositContributions >= 0 ? '+' : ''}
                    style={[
                      styles.metricVal,
                      {
                        color:
                          progress.netDepositContributions >= 0
                            ? tokens.success
                            : tokens.destructive,
                      },
                    ]}
                  />
                </View>
              </View>

              <View style={styles.actionsRow}>
                <View style={styles.flexBtn}>
                  <Button
                    label="Deposit"
                    size="sm"
                    variant="secondary"
                    leftIcon={<ArrowUpRight size={14} color={tokens.success} />}
                    onPress={() => onDeposit(goal)}
                    fullWidth
                  />
                </View>
                <View style={styles.flexBtn}>
                  <Button
                    label="Withdraw"
                    size="sm"
                    variant="ghost"
                    leftIcon={<ArrowDownLeft size={14} color={tokens.mutedForeground} />}
                    onPress={() => onWithdraw(goal)}
                    fullWidth
                  />
                </View>
              </View>

              {progress.deposits.length > 0 ? (
                <View style={[styles.logsWrap, { borderTopColor: tokens.border }]}>
                  <Pressable
                    onPress={() =>
                      setExpandedLogsMap((prev) => ({
                        ...prev,
                        [goal.id]: !prev[goal.id],
                      }))
                    }
                    style={styles.logsHeader}
                  >
                    <Text style={[styles.logsToggleText, { color: tokens.mutedForeground }]}>
                      Recent activity ({progress.deposits.length})
                    </Text>
                    {logsExpanded ? (
                      <ChevronDown size={14} color={tokens.mutedForeground} />
                    ) : (
                      <ChevronRight size={14} color={tokens.mutedForeground} />
                    )}
                  </Pressable>

                  {logsExpanded ? (
                    <View style={styles.logsList}>
                      {progress.deposits.slice(0, 5).map((entry) => {
                        const isWithdrawal = entry.direction === 'withdrawal';
                        return (
                          <View key={entry.transaction.id} style={styles.logRow}>
                            <View style={styles.logMeta}>
                              <Text
                                style={[styles.logTitle, { color: tokens.foreground }]}
                                numberOfLines={1}
                              >
                                {entry.transaction.title}
                              </Text>
                              <Text style={[styles.logDate, { color: tokens.mutedForeground }]}>
                                {entry.transaction.date}
                                {!entry.countsInNetContributions ? ' · linked account transfer' : ''}
                              </Text>
                            </View>
                            <FinanceAmount
                              value={Math.abs(entry.signedAmount)}
                              prefix={isWithdrawal ? '-' : '+'}
                              style={[
                                styles.logAmount,
                                {
                                  color: isWithdrawal ? tokens.destructive : tokens.success,
                                },
                              ]}
                            />
                          </View>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              ) : null}
            </Card>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  overviewCard: { gap: SPACING.sm + 2 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionLink: { fontSize: 12, fontWeight: '600' },
  emptyOverviewRow: { paddingVertical: SPACING.xs },
  emptyOverviewText: { fontSize: 13, lineHeight: 19 },
  overviewList: { gap: SPACING.sm },
  overviewItem: { paddingTop: SPACING.sm, gap: 6 },
  overviewTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  overviewTitleWrap: { flex: 1, gap: 2 },
  overviewTitle: { fontSize: 14, fontWeight: '700' },
  overviewAmounts: { fontSize: 12 },
  miniDepositBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  miniDepositText: { fontSize: 11, fontWeight: '700' },
  sectionStack: { gap: SPACING.sm + 2 },
  sectionToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  toolbarSummary: { fontSize: 12, fontWeight: '600' },
  goalCard: { gap: SPACING.sm + 2 },
  goalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  goalTitleBlock: { flex: 1, gap: 2 },
  goalTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  goalTitle: { fontSize: 15, fontWeight: '700', flexShrink: 1 },
  goalSub: { fontSize: 12 },
  statusPill: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  statusPillText: { fontSize: 10, fontWeight: '700' },
  amountHeroRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  currentAmount: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  targetText: { fontSize: 13 },
  metricsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: SPACING.sm },
  metricCell: { flex: 1, gap: 2 },
  metricLabel: { fontSize: 11 },
  metricVal: { fontSize: 13, fontWeight: '700' },
  doneInline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionsRow: { flexDirection: 'row', gap: SPACING.sm },
  flexBtn: { flex: 1 },
  logsWrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACING.sm,
    gap: SPACING.xs + 2,
  },
  logsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logsToggleText: { fontSize: 12, fontWeight: '600' },
  logsList: { gap: 6 },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  logMeta: { flex: 1, gap: 1 },
  logTitle: { fontSize: 12, fontWeight: '600' },
  logDate: { fontSize: 11 },
  logAmount: { fontSize: 12, fontWeight: '700' },
});
