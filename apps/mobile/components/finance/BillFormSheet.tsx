import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Trash2 } from 'lucide-react-native';
import type { FinanceRecurringBill, RecurringBillCadence } from '@habitflow/core';
import { useFinanceStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ModalSheet } from '../ui';

const CADENCES: RecurringBillCadence[] = ['monthly', 'quarterly', 'half_yearly', 'yearly', 'custom'];

export interface BillFormSheetProps {
  visible: boolean;
  onClose: () => void;
  editingBill?: FinanceRecurringBill | null;
}

export function BillFormSheet({
  visible,
  onClose,
  editingBill,
}: BillFormSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const createRecurringBill = useFinanceStore((s) => s.createRecurringBill);
  const updateRecurringBill = useFinanceStore((s) => s.updateRecurringBill);
  const deleteRecurringBill = useFinanceStore((s) => s.deleteRecurringBill);

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDay, setDueDay] = useState('5');
  const [nextDueDate, setNextDueDate] = useState('');
  const [cadence, setCadence] = useState<RecurringBillCadence>('monthly');
  const [intervalMonths, setIntervalMonths] = useState('2');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingBill) {
      setName(editingBill.name);
      setAmount(String(editingBill.amount));
      setDueDay(String(editingBill.dueDayOfMonth));
      setNextDueDate(editingBill.nextDueDate ?? '');
      setCadence(editingBill.cadence);
      setIntervalMonths(String(editingBill.intervalMonths ?? 2));
    } else {
      setName('');
      setAmount('');
      setDueDay('5');
      setNextDueDate('');
      setCadence('monthly');
      setIntervalMonths('2');
    }
  }, [visible, editingBill]);

  const handleSave = async () => {
    const cleanName = name.trim();
    const numAmt = Number.parseFloat(amount);
    if (!cleanName || !Number.isFinite(numAmt) || numAmt <= 0) return;

    const dueDate = nextDueDate.trim();
    const parsedDate = new Date(dueDate + 'T00:00:00Z');
    const hasDate = /^\d{4}-\d{2}-\d{2}$/.test(dueDate) &&
      Number.isFinite(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === dueDate;
    if ((dueDate || cadence !== 'monthly') && !hasDate) {
      Alert.alert('Confirm the next due date', 'Enter a valid date in YYYY-MM-DD format.');
      return;
    }
    const cleanDay = Math.min(31, Math.max(1, Number.parseInt(dueDay, 10) || 5));
    const defaultCat = categories.find((c) => !c.deletedAt && c.type !== 'income')?.id ?? categories[0]?.id ?? 'bills';
    const defaultAcc = accounts.find((a) => a.isDefault && !a.archived)?.id ?? accounts[0]?.id;

    const cleanInterval = cadence === 'custom' ? Math.max(1, Number.parseInt(intervalMonths, 10) || 2) : undefined;
    setSaving(true);
    try {
      if (editingBill) {
        await updateRecurringBill(editingBill.id, {
          name: cleanName,
          amount: numAmt,
          dueDayOfMonth: hasDate ? Number(dueDate.slice(8)) : cleanDay,
          nextDueDate: hasDate ? dueDate : undefined,
          cadence,
          intervalMonths: cleanInterval,
        });
      } else {
        await createRecurringBill({
          name: cleanName,
          amount: numAmt,
          cadence,
          intervalMonths: cleanInterval,
          dueDayOfMonth: hasDate ? Number(dueDate.slice(8)) : cleanDay,
          nextDueDate: hasDate ? dueDate : undefined,
          categoryId: defaultCat,
          accountId: defaultAcc,
          autoLog: false,
          isActive: true,
          color: '#f59e0b',
          icon: 'Receipt',
        });
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!editingBill) return;
    Alert.alert('Delete Bill', `Delete "${editingBill.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => void deleteRecurringBill(editingBill.id).then(onClose),
      },
    ]);
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={editingBill ? 'Edit Recurring Bill' : 'Add Recurring Bill'}
      footer={
        <View style={styles.footerRow}>
          {editingBill ? (
            <Pressable
              onPress={handleDelete}
              style={[styles.delBtn, { borderColor: tokens.destructive, backgroundColor: tokens.card }]}
            >
              <Trash2 size={18} color={tokens.destructive} />
            </Pressable>
          ) : null}
          <Button
            label={saving ? 'Saving...' : editingBill ? 'Save Bill' : 'Add Bill'}
            onPress={() => void handleSave()}
            loading={saving}
            disabled={!name.trim() || !amount.trim()}
            fullWidth={!editingBill}
            style={editingBill ? styles.flex1 : undefined}
          />
        </View>
      }
    >
      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Bill Name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="e.g. Jio Fiber, Rent, Netflix"
          placeholderTextColor={tokens.mutedForeground}
          style={[styles.input, { borderColor: tokens.border, backgroundColor: tokens.background, color: tokens.foreground }]}
        />
      </View>

      <View style={styles.rowGap}>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Amount (₹)</Text>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="999"
            placeholderTextColor={tokens.mutedForeground}
            style={[styles.input, { borderColor: tokens.border, backgroundColor: tokens.background, color: tokens.foreground }]}
          />
        </View>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Due Day (1-31)</Text>
          <TextInput
            value={dueDay}
            onChangeText={setDueDay}
            keyboardType="number-pad"
            placeholder="5"
            placeholderTextColor={tokens.mutedForeground}
            style={[styles.input, { borderColor: tokens.border, backgroundColor: tokens.background, color: tokens.foreground }]}
          />
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Next due date</Text>
        <TextInput value={nextDueDate} onChangeText={setNextDueDate} placeholder="YYYY-MM-DD" placeholderTextColor={tokens.mutedForeground} style={[styles.input, { borderColor: tokens.border, backgroundColor: tokens.background, color: tokens.foreground }]} />
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Cadence</Text>
        <View style={styles.rowGap}>
          {CADENCES.map((c) => (
            <Chip key={c} label={c} selected={cadence === c} onPress={() => setCadence(c)} />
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
    paddingVertical: 11,
    fontSize: 15,
    fontWeight: '600',
  },
  rowGap: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  flex1: { flex: 1, gap: 6 },
  footerRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  delBtn: {
    width: 46,
    height: 46,
    borderRadius: RADII.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
