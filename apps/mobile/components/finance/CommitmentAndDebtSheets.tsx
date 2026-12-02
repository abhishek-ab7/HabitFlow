import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Trash2 } from 'lucide-react-native';
import {
  getIstIsoDate,
  type CommitmentCategory,
  type DebtBucketType,
  type DebtDirection,
  type DebtRecord,
  type MonthlyCommitment,
} from '@habitflow/core';
import { useFinanceStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ModalSheet } from '../ui';

const COMMITMENT_CATS: Array<{ id: CommitmentCategory; label: string }> = [
  { id: 'family_support', label: 'Family' },
  { id: 'rent', label: 'Rent' },
  { id: 'shared_household', label: 'Household' },
  { id: 'allowance', label: 'Allowance' },
  { id: 'other', label: 'Other' },
];

export function CommitmentFormSheet({
  visible,
  onClose,
  editingCommitment,
}: {
  visible: boolean;
  onClose: () => void;
  editingCommitment?: MonthlyCommitment | null;
}): React.JSX.Element {
  const { tokens } = useAppTheme();
  const createCommitment = useFinanceStore((s) => s.createCommitment);
  const updateCommitment = useFinanceStore((s) => s.updateCommitment);
  const deleteCommitment = useFinanceStore((s) => s.deleteCommitment);

  const [title, setTitle] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDay, setDueDay] = useState('5');
  const [category, setCategory] = useState<CommitmentCategory>('family_support');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingCommitment) {
      setTitle(editingCommitment.title);
      setRecipientName(editingCommitment.recipientName);
      setAmount(String(editingCommitment.monthlyTargetAmount));
      setDueDay(String(editingCommitment.dueDayOfMonth));
      setCategory(editingCommitment.category);
    } else {
      setTitle('');
      setRecipientName('');
      setAmount('');
      setDueDay('5');
      setCategory('family_support');
    }
  }, [visible, editingCommitment]);

  const handleSave = async () => {
    const cleanTitle = title.trim();
    const numAmt = Number.parseFloat(amount);
    if (!cleanTitle || !Number.isFinite(numAmt) || numAmt <= 0) return;

    const cleanDay = Math.min(31, Math.max(1, Number.parseInt(dueDay, 10) || 5));
    setSaving(true);
    try {
      if (editingCommitment) {
        await updateCommitment(editingCommitment.id, {
          title: cleanTitle,
          recipientName: recipientName.trim() || cleanTitle,
          monthlyTargetAmount: numAmt,
          dueDayOfMonth: cleanDay,
          category,
        });
      } else {
        await createCommitment({
          title: cleanTitle,
          recipientName: recipientName.trim() || cleanTitle,
          relationship: 'family',
          monthlyTargetAmount: numAmt,
          dueDayOfMonth: cleanDay,
          category,
          autoRolloverOverpayment: true,
          icon: 'HeartHandshake',
          color: '#ec4899',
          isActive: true,
        });
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!editingCommitment) return;
    Alert.alert('Delete Commitment', `Delete "${editingCommitment.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteCommitment(editingCommitment.id).then(onClose) },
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
      title={editingCommitment ? 'Edit Commitment' : 'Add Monthly Commitment'}
      footer={
        <View style={styles.footerRow}>
          {editingCommitment ? (
            <Pressable onPress={handleDelete} style={[styles.delBtn, { borderColor: tokens.destructive, backgroundColor: tokens.card }]}>
              <Trash2 size={18} color={tokens.destructive} />
            </Pressable>
          ) : null}
          <Button
            label={saving ? 'Saving...' : editingCommitment ? 'Save Commitment' : 'Add Commitment'}
            onPress={() => void handleSave()}
            loading={saving}
            disabled={!title.trim() || !amount.trim()}
            fullWidth={!editingCommitment}
            style={editingCommitment ? styles.flex1 : undefined}
          />
        </View>
      }
    >
      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Title</Text>
        <TextInput value={title} onChangeText={setTitle} placeholder="e.g. Home Support" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
      </View>
      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Recipient</Text>
        <TextInput value={recipientName} onChangeText={setRecipientName} placeholder="e.g. Parents" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
      </View>
      <View style={styles.rowGap}>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Monthly Target (₹)</Text>
          <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="15000" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
        </View>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Due Day</Text>
          <TextInput value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" placeholder="5" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
        </View>
      </View>
      <View style={styles.chipsWrap}>
        {COMMITMENT_CATS.map((c) => (
          <Chip key={c.id} label={c.label} selected={category === c.id} onPress={() => setCategory(c.id)} />
        ))}
      </View>
    </ModalSheet>
  );
}

export function DebtRecordFormSheet({
  visible,
  onClose,
  editingDebt,
}: {
  visible: boolean;
  onClose: () => void;
  editingDebt?: DebtRecord | null;
}): React.JSX.Element {
  const { tokens } = useAppTheme();
  const createDebtRecord = useFinanceStore((s) => s.createDebtRecord);
  const updateDebtRecord = useFinanceStore((s) => s.updateDebtRecord);
  const deleteDebtRecord = useFinanceStore((s) => s.deleteDebtRecord);

  const [personName, setPersonName] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [direction, setDirection] = useState<DebtDirection>('lent');
  const [bucketType, setBucketType] = useState<DebtBucketType>('everyday_split');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingDebt) {
      setPersonName(editingDebt.personName);
      setTitle(editingDebt.title);
      setAmount(String(editingDebt.principalAmount));
      setDirection(editingDebt.direction);
      setBucketType(editingDebt.bucketType ?? 'everyday_split');
    } else {
      setPersonName('');
      setTitle('');
      setAmount('');
      setDirection('lent');
      setBucketType('everyday_split');
    }
  }, [visible, editingDebt]);

  const handleSave = async () => {
    const cleanPerson = personName.trim();
    const numAmt = Number.parseFloat(amount);
    if (!cleanPerson || !Number.isFinite(numAmt) || numAmt <= 0) return;

    setSaving(true);
    try {
      if (editingDebt) {
        const repaid = editingDebt.totalRepaidAmount ?? 0;
        const remaining = Math.max(0, numAmt - repaid);
        await updateDebtRecord(editingDebt.id, {
          personName: cleanPerson,
          title: title.trim() || `${cleanPerson} split`,
          principalAmount: numAmt,
          remainingAmount: remaining,
          direction,
          bucketType,
          status: remaining <= 0 ? 'settled' : 'active',
        });
      } else {
        await createDebtRecord({
          personName: cleanPerson,
          title: title.trim() || `${cleanPerson} split`,
          direction,
          principalAmount: numAmt,
          totalRepaidAmount: 0,
          remainingAmount: numAmt,
          startDate: getIstIsoDate(),
          repaymentSchedule: 'flexible',
          status: 'active',
          bucketType,
          color: direction === 'lent' ? '#10b981' : '#ef4444',
        });
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!editingDebt) return;
    Alert.alert('Delete Entry', `Delete "${editingDebt.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteDebtRecord(editingDebt.id).then(onClose) },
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
      title={editingDebt ? 'Edit Friend Entry' : 'Add Friend Split / Loan'}
      footer={
        <View style={styles.footerRow}>
          {editingDebt ? (
            <Pressable onPress={handleDelete} style={[styles.delBtn, { borderColor: tokens.destructive, backgroundColor: tokens.card }]}>
              <Trash2 size={18} color={tokens.destructive} />
            </Pressable>
          ) : null}
          <Button
            label={saving ? 'Saving...' : editingDebt ? 'Save Entry' : 'Add Entry'}
            onPress={() => void handleSave()}
            loading={saving}
            disabled={!personName.trim() || !amount.trim()}
            fullWidth={!editingDebt}
            style={editingDebt ? styles.flex1 : undefined}
          />
        </View>
      }
    >
      <View style={styles.chipsWrap}>
        <Chip label="They owe me (Lent)" selected={direction === 'lent'} onPress={() => setDirection('lent')} />
        <Chip label="I owe them (Borrowed)" selected={direction === 'borrowed'} onPress={() => setDirection('borrowed')} />
      </View>
      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Friend Name</Text>
        <TextInput value={personName} onChangeText={setPersonName} placeholder="e.g. Rohan" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
      </View>
      <View style={styles.rowGap}>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Amount (₹)</Text>
          <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="650" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
        </View>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Note / Reason</Text>
          <TextInput value={title} onChangeText={setTitle} placeholder="Dinner, Trip..." placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
        </View>
      </View>
      <View style={styles.chipsWrap}>
        <Chip label="Everyday Split" selected={bucketType === 'everyday_split'} onPress={() => setBucketType('everyday_split')} />
        <Chip label="Long-Term Loan" selected={bucketType === 'long_term_loan'} onPress={() => setBucketType('long_term_loan')} />
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '700' },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
