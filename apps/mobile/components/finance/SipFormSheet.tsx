import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Trash2 } from 'lucide-react-native';
import { getIstIsoDate, type FinanceSipPlan, type SipAssetClass } from '@habitflow/core';
import { useFinanceStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ModalSheet } from '../ui';

const ASSET_CLASSES: Array<{ id: SipAssetClass; label: string }> = [
  { id: 'equity_mf', label: 'Equity MF' },
  { id: 'debt_mf', label: 'Debt MF' },
  { id: 'stocks', label: 'Stocks' },
  { id: 'gold', label: 'Gold' },
  { id: 'fd_rd', label: 'FD / RD' },
];

export interface SipFormSheetProps {
  visible: boolean;
  onClose: () => void;
  editingSip?: FinanceSipPlan | null;
}

export function SipFormSheet({
  visible,
  onClose,
  editingSip,
}: SipFormSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const createSipPlan = useFinanceStore((s) => s.createSipPlan);
  const updateSipPlan = useFinanceStore((s) => s.updateSipPlan);
  const deleteSipPlan = useFinanceStore((s) => s.deleteSipPlan);

  const [name, setName] = useState('');
  const [platform, setPlatform] = useState('');
  const [assetClass, setAssetClass] = useState<SipAssetClass>('equity_mf');
  const [monthlyAmount, setMonthlyAmount] = useState('');
  const [sipDay, setSipDay] = useState('10');
  const [totalInvested, setTotalInvested] = useState('0');
  const [currentValue, setCurrentValue] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingSip) {
      setName(editingSip.name);
      setPlatform(editingSip.platform ?? '');
      setAssetClass(editingSip.assetClass);
      setMonthlyAmount(String(editingSip.monthlyAmount));
      setSipDay(String(editingSip.sipDayOfMonth));
      setTotalInvested(String(editingSip.totalInvested));
      setCurrentValue(editingSip.valuationDate || editingSip.currentValue > 0 ? String(editingSip.currentValue) : '');
    } else {
      setName('');
      setPlatform('Zerodha Coin');
      setAssetClass('equity_mf');
      setMonthlyAmount('');
      setSipDay('10');
      setTotalInvested('0');
      setCurrentValue('');
    }
  }, [visible, editingSip]);

  const handleSave = async () => {
    const cleanName = name.trim();
    const numMonthly = Number.parseFloat(monthlyAmount);
    if (!cleanName || !Number.isFinite(numMonthly) || numMonthly <= 0) return;

    const numDay = Math.min(31, Math.max(1, Number.parseInt(sipDay, 10) || 10));
    const numInvested = Math.max(0, Number.parseFloat(totalInvested) || 0);
    const parsedValue = Number.parseFloat(currentValue);
    const hasValuation = Number.isFinite(parsedValue) && parsedValue >= 0;
    const numCurrent = hasValuation ? parsedValue : 0;
    const valuationDate = hasValuation ? getIstIsoDate() : undefined;

    const defaultCat = categories[0]?.id ?? 'investment';
    const defaultAcc = accounts.find((a) => a.isDefault && !a.archived)?.id ?? accounts[0]?.id;

    setSaving(true);
    try {
      if (editingSip) {
        await updateSipPlan(editingSip.id, {
          name: cleanName,
          platform: platform.trim() || undefined,
          assetClass,
          monthlyAmount: numMonthly,
          sipDayOfMonth: numDay,
          totalInvested: numInvested,
          currentValue: numCurrent,
          valuationDate,
        });
      } else {
        await createSipPlan({
          name: cleanName,
          platform: platform.trim() || undefined,
          assetClass,
          monthlyAmount: numMonthly,
          sipDayOfMonth: numDay,
          startDate: getIstIsoDate(),
          totalInvested: numInvested,
          currentValue: numCurrent,
          valuationDate,
          accountId: defaultAcc,
          categoryId: defaultCat,
          isActive: true,
          color: '#10b981',
        });
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!editingSip) return;
    Alert.alert('Delete SIP', `Delete "${editingSip.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => void deleteSipPlan(editingSip.id).then(onClose),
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
      title={editingSip ? 'Edit SIP Plan' : 'Add SIP Plan'}
      footer={
        <View style={styles.footerRow}>
          {editingSip ? (
            <Pressable
              onPress={handleDelete}
              style={[styles.delBtn, { borderColor: tokens.destructive, backgroundColor: tokens.card }]}
            >
              <Trash2 size={18} color={tokens.destructive} />
            </Pressable>
          ) : null}
          <Button
            label={saving ? 'Saving...' : editingSip ? 'Save SIP' : 'Add SIP'}
            onPress={() => void handleSave()}
            loading={saving}
            disabled={!name.trim() || !monthlyAmount.trim()}
            fullWidth={!editingSip}
            style={editingSip ? styles.flex1 : undefined}
          />
        </View>
      }
    >
      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Fund / SIP Name</Text>
        <TextInput value={name} onChangeText={setName} placeholder="e.g. Nifty 50 Index Fund" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
      </View>
      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Asset Class</Text>
        <View style={styles.chipsWrap}>
          {ASSET_CLASSES.map((a) => (
            <Chip key={a.id} label={a.label} selected={assetClass === a.id} onPress={() => setAssetClass(a.id)} />
          ))}
        </View>
      </View>
      <View style={styles.rowGap}>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Monthly SIP (₹)</Text>
          <TextInput value={monthlyAmount} onChangeText={setMonthlyAmount} keyboardType="decimal-pad" placeholder="5000" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
        </View>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>SIP Day</Text>
          <TextInput value={sipDay} onChangeText={setSipDay} keyboardType="number-pad" placeholder="10" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
        </View>
      </View>
      <View style={styles.rowGap}>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Invested (₹)</Text>
          <TextInput value={totalInvested} onChangeText={setTotalInvested} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
        </View>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Current Value (₹)</Text>
          <TextInput value={currentValue} onChangeText={setCurrentValue} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
        </View>
      </View>
      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Platform</Text>
        <TextInput value={platform} onChangeText={setPlatform} placeholder="Groww, Coin, Kuvera" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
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
