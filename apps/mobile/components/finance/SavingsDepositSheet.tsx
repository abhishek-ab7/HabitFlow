import React, { useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react-native';
import {
  computeSavingsGoalProgress,
  getIstIsoDate,
  type Goal,
} from '@habitflow/core';
import { useFinanceStore, usePlatform } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ModalSheet } from '../ui';
import { FinanceAmount } from './shared/FinancePrivacyContext';

export interface SavingsDepositSheetProps {
  visible: boolean;
  onClose: () => void;
  goal: Goal | null;
  initialDirection?: 'deposit' | 'withdrawal';
}

const PRESET_AMOUNTS = [1000, 2500, 5000, 10000];

export function SavingsDepositSheet({
  visible,
  onClose,
  goal,
  initialDirection = 'deposit',
}: SavingsDepositSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { notifier } = usePlatform();

  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const sipPlans = useFinanceStore((s) => s.financeSipPlans);
  const transactions = useFinanceStore((s) => s.transactions);
  const createTransaction = useFinanceStore((s) => s.createTransaction);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived && !a.deletedAt),
    [accounts]
  );

  const [direction, setDirection] = useState<'deposit' | 'withdrawal'>(initialDirection);
  const [amountStr, setAmountStr] = useState('');
  const [accountId, setAccountId] = useState('');
  const [date, setDate] = useState(getIstIsoDate());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const goalProgress = useMemo(() => {
    if (!goal) return null;
    return computeSavingsGoalProgress(goal, {
      accounts,
      sipPlans,
      transactions,
      todayIso: getIstIsoDate(),
    });
  }, [goal, accounts, sipPlans, transactions]);

  useEffect(() => {
    if (!visible) return;
    setDirection(initialDirection);
    setAmountStr('');
    const currentAccounts = useFinanceStore
      .getState()
      .accounts.filter((a) => !a.archived && !a.deletedAt);
    const defaultAcc = currentAccounts.find((a) => a.isDefault) ?? currentAccounts[0];
    setAccountId(defaultAcc?.id ?? '');
    setDate(getIstIsoDate());
    setNotes('');
    setSaving(false);
  }, [visible, initialDirection, goal?.id]);

  useEffect(() => {
    if (!visible || accountId || activeAccounts.length === 0) return;
    const defaultAcc = activeAccounts.find((a) => a.isDefault) ?? activeAccounts[0];
    if (defaultAcc) setAccountId(defaultAcc.id);
  }, [visible, accountId, activeAccounts]);

  const parsedAmount = Number.parseFloat(amountStr);
  const canSubmit = Boolean(goal) && Number.isFinite(parsedAmount) && parsedAmount > 0;

  const resolveCategoryId = (): string => {
    const activeCats = categories.filter((c) => !c.archived && !c.deletedAt);
    const bySlug = activeCats.find((c) => c.slug === 'investments-savings');
    if (bySlug) return bySlug.id;
    if (direction === 'withdrawal') {
      const inc = activeCats.find((c) => c.type === 'income' || c.type === 'both');
      if (inc) return inc.id;
    } else {
      const exp = activeCats.find((c) => c.type === 'expense' || c.type === 'both');
      if (exp) return exp.id;
    }
    return activeCats[0]?.id ?? 'investments-savings';
  };

  const handleSave = async () => {
    if (!goal || !canSubmit || saving) return;
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(date.trim())
      ? date.trim()
      : getIstIsoDate();
    const resolvedAccId = accountId || activeAccounts[0]?.id || 'default';
    const isWithdrawal = direction === 'withdrawal';

    setSaving(true);
    try {
      await createTransaction({
        title: `${goal.title} ${isWithdrawal ? 'Withdrawal' : 'Deposit'}`,
        amount: parsedAmount,
        type: isWithdrawal ? 'income' : 'investment',
        categoryId: resolveCategoryId(),
        accountId: resolvedAccId,
        date: cleanDate,
        notes: notes.trim() || undefined,
        tags: [isWithdrawal ? 'savings-withdrawal' : 'savings-deposit'],
        linkedGoalId: goal.id,
      });

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined
      );
      notifier.success(
        isWithdrawal
          ? `Withdrawal logged for ${goal.title}`
          : `Deposit added to ${goal.title}`
      );
      onClose();
    } catch (err) {
      Alert.alert(
        'Save Error',
        err instanceof Error ? err.message : 'Failed to log savings entry.'
      );
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = [
    styles.input,
    {
      borderColor: tokens.border,
      backgroundColor: tokens.background,
      color: tokens.foreground,
    },
  ];

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={goal ? goal.title : 'Savings Entry'}
      subtitle={
        goalProgress ? (
          'Track deposits and withdrawals directly against this goal'
        ) : undefined
      }
      footer={
        <Button
          label={
            saving
              ? 'Saving...'
              : direction === 'withdrawal'
                ? 'Log Withdrawal'
                : 'Log Deposit'
          }
          variant={direction === 'withdrawal' ? 'destructive' : 'primary'}
          onPress={() => void handleSave()}
          loading={saving}
          disabled={!canSubmit}
          fullWidth
        />
      }
    >
      {goalProgress ? (
        <View
          style={[
            styles.progressBanner,
            { backgroundColor: tokens.muted, borderColor: tokens.border },
          ]}
        >
          <View style={styles.bannerCol}>
            <Text style={[styles.bannerLabel, { color: tokens.mutedForeground }]}>Saved</Text>
            <FinanceAmount
              value={goalProgress.currentAmount}
              style={[styles.bannerVal, { color: tokens.foreground }]}
            />
          </View>
          <View style={styles.bannerCol}>
            <Text style={[styles.bannerLabel, { color: tokens.mutedForeground }]}>Target</Text>
            <FinanceAmount
              value={goalProgress.targetAmount}
              style={[styles.bannerVal, { color: tokens.foreground }]}
            />
          </View>
          <View style={styles.bannerCol}>
            <Text style={[styles.bannerLabel, { color: tokens.mutedForeground }]}>Remaining</Text>
            <FinanceAmount
              value={goalProgress.remainingAmount}
              style={[styles.bannerVal, { color: tokens.primary }]}
            />
          </View>
        </View>
      ) : null}

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Entry Type</Text>
        <View style={styles.chipWrap}>
          <Chip
            label="Deposit"
            selected={direction === 'deposit'}
            color={tokens.success}
            icon={
              <ArrowUpRight
                size={13}
                color={direction === 'deposit' ? tokens.primaryForeground : tokens.success}
              />
            }
            onPress={() => setDirection('deposit')}
          />
          <Chip
            label="Withdrawal"
            selected={direction === 'withdrawal'}
            color={tokens.destructive}
            icon={
              <ArrowDownLeft
                size={13}
                color={
                  direction === 'withdrawal' ? tokens.primaryForeground : tokens.destructive
                }
              />
            }
            onPress={() => setDirection('withdrawal')}
          />
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Amount (₹)</Text>
        <TextInput
          value={amountStr}
          onChangeText={setAmountStr}
          keyboardType="decimal-pad"
          placeholder="5000"
          placeholderTextColor={tokens.mutedForeground}
          style={inputStyle}
        />
        <View style={styles.chipWrap}>
          {PRESET_AMOUNTS.map((amt) => (
            <Chip
              key={amt}
              label={`₹${amt.toLocaleString('en-IN')}`}
              onPress={() => setAmountStr(String(amt))}
            />
          ))}
          {goalProgress && goalProgress.remainingAmount > 0 && direction === 'deposit' ? (
            <Chip
              label="Fill Remaining"
              onPress={() => setAmountStr(String(goalProgress.remainingAmount))}
            />
          ) : null}
        </View>
      </View>

      {activeAccounts.length > 0 ? (
        <View style={styles.field}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Account</Text>
          <View style={styles.chipWrap}>
            {activeAccounts.map((acc) => (
              <Chip
                key={acc.id}
                label={acc.name}
                selected={accountId === acc.id}
                onPress={() => setAccountId(acc.id)}
              />
            ))}
          </View>
        </View>
      ) : null}

      <View style={styles.rowGap}>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Date</Text>
          <TextInput
            value={date}
            onChangeText={setDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={tokens.mutedForeground}
            style={inputStyle}
          />
        </View>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Note (Optional)</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Bonus / monthly transfer"
            placeholderTextColor={tokens.mutedForeground}
            style={inputStyle}
          />
        </View>
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  progressBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  bannerCol: { flex: 1, gap: 2 },
  bannerLabel: { fontSize: 11, fontWeight: '600' },
  bannerVal: { fontSize: 14, fontWeight: '700' },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    fontSize: 15,
    fontWeight: '600',
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rowGap: { flexDirection: 'row', gap: 10 },
  flex1: { flex: 1, gap: 6 },
});
