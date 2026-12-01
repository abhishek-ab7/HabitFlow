import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinanceStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ModalSheet } from '../ui';
import { formatMonthLabel } from './finance-format';

const PAYDAY_PRESETS = [1, 5, 7, 25, 28, 30];

export interface MonthlyBudgetSheetProps {
  visible: boolean;
  onClose: () => void;
  monthKey: string;
}

export function MonthlyBudgetSheet({
  visible,
  onClose,
  monthKey,
}: MonthlyBudgetSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const budgets = useFinanceStore((s) => s.budgets);
  const upsertBudget = useFinanceStore((s) => s.upsertBudget);

  const existingBudget = useMemo(
    () => budgets.find((b) => b.monthKey === monthKey && !b.deletedAt) ?? null,
    [budgets, monthKey]
  );

  const [totalBudget, setTotalBudget] = useState('');
  const [expectedIncome, setExpectedIncome] = useState('');
  const [plannedSip, setPlannedSip] = useState('');
  const [paydayOfMonth, setPaydayOfMonth] = useState('1');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTotalBudget(existingBudget?.totalBudget ? String(existingBudget.totalBudget) : '');
    setExpectedIncome(existingBudget?.expectedIncome ? String(existingBudget.expectedIncome) : '');
    setPlannedSip(existingBudget?.plannedSipAmount ? String(existingBudget.plannedSipAmount) : '');
    setPaydayOfMonth(String(existingBudget?.paydayOfMonth ?? 1));
  }, [visible, existingBudget]);

  const handleSave = async () => {
    const budgetVal = Math.max(0, Number.parseFloat(totalBudget) || 0);
    const incomeVal = Math.max(0, Number.parseFloat(expectedIncome) || 0);
    const sipVal = Math.max(0, Number.parseFloat(plannedSip) || 0);
    const paydayVal = Math.min(31, Math.max(1, Number.parseInt(paydayOfMonth, 10) || 1));

    setIsSaving(true);
    try {
      await upsertBudget({
        id: existingBudget?.id,
        monthKey,
        totalBudget: budgetVal,
        expectedIncome: incomeVal,
        plannedSipAmount: sipVal,
        paydayOfMonth: paydayVal,
        budgetMode: existingBudget?.budgetMode ?? 'cap',
        currency: 'INR',
        notes: existingBudget?.notes,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Monthly Budget & Payday"
      subtitle={`Configure targets for ${formatMonthLabel(monthKey)}`}
      footer={
        <Button
          label={isSaving ? 'Saving...' : 'Save Budget Plan'}
          onPress={() => void handleSave()}
          loading={isSaving}
          fullWidth
        />
      }
    >
      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>
          Monthly Spend Target (₹)
        </Text>
        <TextInput
          value={totalBudget}
          onChangeText={setTotalBudget}
          keyboardType="decimal-pad"
          placeholder="e.g. 35000"
          placeholderTextColor={tokens.mutedForeground}
          style={[
            styles.input,
            { backgroundColor: tokens.background, borderColor: tokens.border, color: tokens.foreground },
          ]}
        />
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>
          Expected Monthly Income (₹)
        </Text>
        <TextInput
          value={expectedIncome}
          onChangeText={setExpectedIncome}
          keyboardType="decimal-pad"
          placeholder="e.g. 85000"
          placeholderTextColor={tokens.mutedForeground}
          style={[
            styles.input,
            { backgroundColor: tokens.background, borderColor: tokens.border, color: tokens.foreground },
          ]}
        />
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>
          Planned Monthly SIPs (₹)
        </Text>
        <TextInput
          value={plannedSip}
          onChangeText={setPlannedSip}
          keyboardType="decimal-pad"
          placeholder="e.g. 15000"
          placeholderTextColor={tokens.mutedForeground}
          style={[
            styles.input,
            { backgroundColor: tokens.background, borderColor: tokens.border, color: tokens.foreground },
          ]}
        />
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>
          Payday Cycle (Day of Month: 1–31)
        </Text>
        <TextInput
          value={paydayOfMonth}
          onChangeText={setPaydayOfMonth}
          keyboardType="number-pad"
          placeholder="1"
          placeholderTextColor={tokens.mutedForeground}
          style={[
            styles.input,
            { backgroundColor: tokens.background, borderColor: tokens.border, color: tokens.foreground },
          ]}
        />
        <View style={styles.presetRow}>
          {PAYDAY_PRESETS.map((day) => (
            <Chip
              key={day}
              label={`Day ${day}`}
              selected={paydayOfMonth === String(day)}
              onPress={() => setPaydayOfMonth(String(day))}
            />
          ))}
        </View>
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    height: 46,
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs + 2, marginTop: 4 },
});
