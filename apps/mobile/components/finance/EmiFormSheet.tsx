import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Trash2 } from 'lucide-react-native';
import { getIstIsoDate, type EmiTracker } from '@habitflow/core';
import { useFinanceStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, ModalSheet } from '../ui';

export interface EmiFormSheetProps {
  visible: boolean;
  onClose: () => void;
  editingEmi?: EmiTracker | null;
}

export function EmiFormSheet({
  visible,
  onClose,
  editingEmi,
}: EmiFormSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const createEmiTracker = useFinanceStore((s) => s.createEmiTracker);
  const updateEmiTracker = useFinanceStore((s) => s.updateEmiTracker);
  const deleteEmiTracker = useFinanceStore((s) => s.deleteEmiTracker);

  const [loanName, setLoanName] = useState('');
  const [lenderName, setLenderName] = useState('');
  const [principal, setPrincipal] = useState('');
  const [emiAmount, setEmiAmount] = useState('');
  const [tenureMonths, setTenureMonths] = useState('12');
  const [paidMonths, setPaidMonths] = useState('0');
  const [billingDay, setBillingDay] = useState('5');
  const [interestRate, setInterestRate] = useState('10.5');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingEmi) {
      setLoanName(editingEmi.loanName);
      setLenderName(editingEmi.lenderName);
      setPrincipal(String(editingEmi.principalAmount));
      setEmiAmount(String(editingEmi.emiAmount));
      setTenureMonths(String(editingEmi.tenureMonths));
      setPaidMonths(String(editingEmi.paidMonths));
      setBillingDay(String(editingEmi.billingDayOfMonth));
      setInterestRate(String(editingEmi.interestRateAnnual));
    } else {
      setLoanName('');
      setLenderName('');
      setPrincipal('');
      setEmiAmount('');
      setTenureMonths('12');
      setPaidMonths('0');
      setBillingDay('5');
      setInterestRate('10.5');
    }
  }, [visible, editingEmi]);

  const handleSave = async () => {
    const cleanLoan = loanName.trim();
    const numEmi = Number.parseFloat(emiAmount);
    if (!cleanLoan || !Number.isFinite(numEmi) || numEmi <= 0) return;

    const numTenure = Math.max(1, Number.parseInt(tenureMonths, 10) || 12);
    const numPaid = Math.min(numTenure, Math.max(0, Number.parseInt(paidMonths, 10) || 0));
    const numPrincipal = Math.max(0, Number.parseFloat(principal) || numEmi * numTenure);
    const numRate = Math.max(0, Number.parseFloat(interestRate) || 0);
    const numDay = Math.min(31, Math.max(1, Number.parseInt(billingDay, 10) || 5));

    const defaultCat = categories.find((c) => !c.deletedAt && c.type !== 'income')?.id ?? categories[0]?.id ?? 'emi';
    const defaultAcc = accounts.find((a) => a.isDefault && !a.archived)?.id ?? accounts[0]?.id;

    setSaving(true);
    try {
      if (editingEmi) {
        await updateEmiTracker(editingEmi.id, {
          loanName: cleanLoan,
          lenderName: lenderName.trim() || 'Bank',
          principalAmount: numPrincipal,
          interestRateAnnual: numRate,
          emiAmount: numEmi,
          tenureMonths: numTenure,
          paidMonths: numPaid,
          billingDayOfMonth: numDay,
          status: numPaid >= numTenure ? 'completed' : 'active',
        });
      } else {
        await createEmiTracker({
          loanName: cleanLoan,
          lenderName: lenderName.trim() || 'Bank',
          principalAmount: numPrincipal,
          interestRateAnnual: numRate,
          emiAmount: numEmi,
          tenureMonths: numTenure,
          paidMonths: numPaid,
          startDate: getIstIsoDate(),
          billingDayOfMonth: numDay,
          categoryId: defaultCat,
          accountId: defaultAcc,
          autoCreateTaskReminder: true,
          status: numPaid >= numTenure ? 'completed' : 'active',
        });
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!editingEmi) return;
    Alert.alert('Delete EMI', `Delete "${editingEmi.loanName}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => void deleteEmiTracker(editingEmi.id).then(onClose),
      },
    ]);
  };

  const inputStyle = [
    styles.input,
    { borderColor: tokens.border, backgroundColor: tokens.background, color: tokens.foreground },
  ];

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={editingEmi ? 'Edit EMI Loan' : 'Add EMI Loan'}
      footer={
        <View style={styles.footerRow}>
          {editingEmi ? (
            <Pressable
              onPress={handleDelete}
              style={[styles.delBtn, { borderColor: tokens.destructive, backgroundColor: tokens.card }]}
            >
              <Trash2 size={18} color={tokens.destructive} />
            </Pressable>
          ) : null}
          <Button
            label={saving ? 'Saving...' : editingEmi ? 'Save EMI' : 'Add EMI'}
            onPress={() => void handleSave()}
            loading={saving}
            disabled={!loanName.trim() || !emiAmount.trim()}
            fullWidth={!editingEmi}
            style={editingEmi ? styles.flex1 : undefined}
          />
        </View>
      }
    >
      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Loan Name</Text>
        <TextInput value={loanName} onChangeText={setLoanName} placeholder="e.g. Car Loan" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
      </View>
      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Lender</Text>
        <TextInput value={lenderName} onChangeText={setLenderName} placeholder="e.g. HDFC Bank" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
      </View>
      <View style={styles.rowGap}>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Monthly EMI (₹)</Text>
          <TextInput value={emiAmount} onChangeText={setEmiAmount} keyboardType="decimal-pad" placeholder="12500" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
        </View>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Principal (₹)</Text>
          <TextInput value={principal} onChangeText={setPrincipal} keyboardType="decimal-pad" placeholder="500000" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
        </View>
      </View>
      <View style={styles.rowGap}>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Tenure (mo)</Text>
          <TextInput value={tenureMonths} onChangeText={setTenureMonths} keyboardType="number-pad" placeholder="12" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
        </View>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Paid (mo)</Text>
          <TextInput value={paidMonths} onChangeText={setPaidMonths} keyboardType="number-pad" placeholder="0" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
        </View>
      </View>
      <View style={styles.rowGap}>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Interest % p.a.</Text>
          <TextInput value={interestRate} onChangeText={setInterestRate} keyboardType="decimal-pad" placeholder="10.5" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
        </View>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Due Day</Text>
          <TextInput value={billingDay} onChangeText={setBillingDay} keyboardType="number-pad" placeholder="5" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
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
    paddingVertical: 10,
    fontSize: 15,
    fontWeight: '600',
  },
  rowGap: { flexDirection: 'row', gap: 10 },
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
