import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Trash2 } from 'lucide-react-native';
import {
  computeCreditCardSummary,
  getIstIsoDate,
  type FinanceAccount,
  type FinanceAccountType,
} from '@habitflow/core';
import { useFinanceStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ModalSheet } from '../ui';

const ACCOUNT_TYPES: Array<{ id: FinanceAccountType; label: string }> = [
  { id: 'bank', label: 'Bank' },
  { id: 'credit_card', label: 'Credit Card' },
  { id: 'upi', label: 'UPI' },
  { id: 'wallet', label: 'Wallet' },
  { id: 'cash', label: 'Cash' },
  { id: 'investment', label: 'Investment' },
];

export interface AccountFormSheetProps {
  visible: boolean;
  onClose: () => void;
  editingAccount?: FinanceAccount | null;
}

export function AccountFormSheet({
  visible,
  onClose,
  editingAccount,
}: AccountFormSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const createAccount = useFinanceStore((s) => s.createAccount);
  const updateAccount = useFinanceStore((s) => s.updateAccount);
  const deleteAccount = useFinanceStore((s) => s.deleteAccount);

  const [name, setName] = useState('');
  const [type, setType] = useState<FinanceAccountType>('bank');
  const [balance, setBalance] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [billingDay, setBillingDay] = useState('15');
  const [dueDay, setDueDay] = useState('5');
  const [isDefault, setIsDefault] = useState(false);
  const [confirmSpendable, setConfirmSpendable] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const isEditing = Boolean(editingAccount);

  useEffect(() => {
    if (!visible) return;
    if (editingAccount) {
      setName(editingAccount.name);
      setType(editingAccount.type);
      const { transactions, creditCardStatements } = useFinanceStore.getState();
      const displayBalance =
        editingAccount.type === 'credit_card'
          ? computeCreditCardSummary({
              account: editingAccount,
              transactions,
              persistedStatements: creditCardStatements,
              referenceDate: getIstIsoDate(),
            }).totalOutstanding
          : editingAccount.balance ?? 0;
      setBalance(String(displayBalance));
      setCreditLimit(editingAccount.creditLimit ? String(editingAccount.creditLimit) : '');
      setBillingDay(String(editingAccount.billingDay ?? editingAccount.statementDay ?? 15));
      setDueDay(String(editingAccount.dueDay ?? 5));
      setIsDefault(Boolean(editingAccount.isDefault));
      setConfirmSpendable(Boolean(editingAccount.spendableBalanceConfirmed));
    } else {
      setName('');
      setType('bank');
      setBalance('');
      setConfirmSpendable(false);
      setCreditLimit('100000');
      setBillingDay('15');
      setDueDay('5');
      setIsDefault(false);
    }
  }, [visible, editingAccount]);

  const handleSave = async () => {
    const cleanName = name.trim();
    if (!cleanName) return;

    const numBalance = Number.parseFloat(balance) || 0;
    const signedBalance =
      type === 'credit_card' ? (numBalance === 0 ? 0 : -Math.abs(numBalance)) : numBalance;
    const numLimit = Math.max(0, Number.parseFloat(creditLimit) || 0);
    const numBilling = Math.min(31, Math.max(1, Number.parseInt(billingDay, 10) || 15));
    const numDue = Math.min(31, Math.max(1, Number.parseInt(dueDay, 10) || 5));

    setIsSaving(true);
    try {
      const payload = {
        name: cleanName,
        type,
        balance: signedBalance,
        creditLimit: type === 'credit_card' ? numLimit : undefined,
        billingDay: type === 'credit_card' ? numBilling : undefined,
        statementDay: type === 'credit_card' ? numBilling : undefined,
        dueDay: type === 'credit_card' ? numDue : undefined,
        includeInNetWorth: true,
        spendableBalanceConfirmed: confirmSpendable && type !== 'credit_card' && type !== 'investment' && Number.isFinite(Number.parseFloat(balance)),
        currency: 'INR',
        color: editingAccount?.color ?? '#10b981',
        icon: editingAccount?.icon ?? (type === 'credit_card' ? 'CreditCard' : 'Landmark'),
        isDefault,
        archived: false,
      };

      if (editingAccount) {
        await updateAccount(editingAccount.id, payload);
      } else {
        await createAccount(payload);
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = () => {
    if (!editingAccount) return;
    Alert.alert('Delete Account', `Remove "${editingAccount.name}"? Existing transactions remain.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void deleteAccount(editingAccount.id).then(onClose);
        },
      },
    ]);
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={isEditing ? 'Edit Account / Card' : 'Add Account or Card'}
      subtitle="Bank, Credit Card, UPI, Cash, Wallet or Investment"
      footer={
        <View style={styles.footerRow}>
          {isEditing ? (
            <Pressable
              onPress={handleDelete}
              style={[styles.delBtn, { backgroundColor: tokens.card, borderColor: tokens.destructive }]}
              accessibilityLabel="Delete account"
            >
              <Trash2 size={18} color={tokens.destructive} />
            </Pressable>
          ) : null}
          <Button
            label={isSaving ? 'Saving...' : isEditing ? 'Save Changes' : 'Add Account'}
            onPress={() => void handleSave()}
            loading={isSaving}
            disabled={!name.trim()}
            fullWidth={!isEditing}
            style={isEditing ? styles.saveFlex : undefined}
          />
        </View>
      }
    >
      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Account Type</Text>
        <View style={styles.chipsWrap}>
          {ACCOUNT_TYPES.map((item) => (
            <Chip
              key={item.id}
              label={item.label}
              selected={type === item.id}
              onPress={() => setType(item.id)}
            />
          ))}
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Account / Card Name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={type === 'credit_card' ? 'e.g. HDFC Regalia' : 'e.g. SBI Savings'}
          placeholderTextColor={tokens.mutedForeground}
          style={[
            styles.input,
            { backgroundColor: tokens.background, borderColor: tokens.border, color: tokens.foreground },
          ]}
        />
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>
          {type === 'credit_card' ? 'Current Outstanding Balance (₹)' : 'Current Balance (₹)'}
        </Text>
        <TextInput
          value={balance}
          onChangeText={setBalance}
          keyboardType="numeric"
          placeholder="0"
          placeholderTextColor={tokens.mutedForeground}
          style={[
            styles.input,
            { backgroundColor: tokens.background, borderColor: tokens.border, color: tokens.foreground },
          ]}
        />
      </View>

      {type === 'credit_card' ? (
        <>
          <View style={styles.field}>
            <Text style={[styles.label, { color: tokens.mutedForeground }]}>Credit Limit (₹)</Text>
            <TextInput
              value={creditLimit}
              onChangeText={setCreditLimit}
              keyboardType="decimal-pad"
              placeholder="100000"
              placeholderTextColor={tokens.mutedForeground}
              style={[
                styles.input,
                { backgroundColor: tokens.background, borderColor: tokens.border, color: tokens.foreground },
              ]}
            />
          </View>
          <View style={styles.rowGap}>
            <View style={styles.halfField}>
              <Text style={[styles.label, { color: tokens.mutedForeground }]}>Statement Day</Text>
              <TextInput
                value={billingDay}
                onChangeText={setBillingDay}
                keyboardType="number-pad"
                placeholder="15"
                placeholderTextColor={tokens.mutedForeground}
                style={[
                  styles.input,
                  { backgroundColor: tokens.background, borderColor: tokens.border, color: tokens.foreground },
                ]}
              />
            </View>
            <View style={styles.halfField}>
              <Text style={[styles.label, { color: tokens.mutedForeground }]}>Due Day</Text>
              <TextInput
                value={dueDay}
                onChangeText={setDueDay}
                keyboardType="number-pad"
                placeholder="5"
                placeholderTextColor={tokens.mutedForeground}
                style={[
                  styles.input,
                  { backgroundColor: tokens.background, borderColor: tokens.border, color: tokens.foreground },
                ]}
              />
            </View>
          </View>
        </>
      ) : null}

      <View style={styles.switchRow}>
        <Text style={[styles.switchLabel, { color: tokens.foreground }]}>Set as default account</Text>
        <Switch
          value={isDefault}
          onValueChange={setIsDefault}
          trackColor={{ false: tokens.muted, true: tokens.primary }}
          thumbColor={tokens.foreground}
        />
      </View>
      {['bank', 'cash', 'upi', 'wallet'].includes(type) && (
        <Chip label="Include confirmed balance in Safe-to-Spend"
          selected={confirmSpendable} onPress={() => setConfirmSpendable((confirmed) => !confirmed)} />
      )}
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
    paddingVertical: 11,
    fontSize: 15,
    fontWeight: '600',
  },
  rowGap: { flexDirection: 'row', gap: 10 },
  halfField: { flex: 1, gap: 6 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  switchLabel: { fontSize: 14, fontWeight: '600' },
  footerRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  delBtn: {
    width: 46,
    height: 46,
    borderRadius: RADII.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveFlex: { flex: 1 },
});
