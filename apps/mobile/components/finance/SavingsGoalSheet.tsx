import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Star, Trash2 } from 'lucide-react-native';
import {
  addDays,
  getIstIsoDate,
  PRIORITY_LABELS,
  type Goal,
  type Priority,
} from '@habitflow/core';
import { useFinanceStore, useGoalStore, usePlatform } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ModalSheet } from '../ui';

export interface SavingsGoalSheetProps {
  visible: boolean;
  onClose: () => void;
  editingGoal?: Goal | null;
}

const PRIORITIES: Priority[] = ['high', 'medium', 'low'];

export function SavingsGoalSheet({
  visible,
  onClose,
  editingGoal,
}: SavingsGoalSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { notifier } = usePlatform();

  const createGoal = useGoalStore((s) => s.createGoal);
  const editGoal = useGoalStore((s) => s.editGoal);
  const deleteGoal = useGoalStore((s) => s.deleteGoal);

  const accounts = useFinanceStore((s) => s.accounts);
  const sipPlans = useFinanceStore((s) => s.financeSipPlans);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived && !a.deletedAt && a.type !== 'credit_card'),
    [accounts]
  );
  const activeSips = useMemo(
    () => sipPlans.filter((s) => !s.deletedAt && s.isActive),
    [sipPlans]
  );

  const [title, setTitle] = useState('');
  const [targetAmountStr, setTargetAmountStr] = useState('');
  const [startingAmountStr, setStartingAmountStr] = useState('');
  const [deadline, setDeadline] = useState('');
  const [priority, setPriority] = useState<Priority>('high');
  const [isFocus, setIsFocus] = useState(false);
  const [description, setDescription] = useState('');
  const [linkedAccountIds, setLinkedAccountIds] = useState<string[]>([]);
  const [linkedSipIds, setLinkedSipIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const today = getIstIsoDate();
    if (editingGoal) {
      setTitle(editingGoal.title);
      setTargetAmountStr(
        editingGoal.financialLink?.targetAmount
          ? String(editingGoal.financialLink.targetAmount)
          : ''
      );
      setStartingAmountStr(
        editingGoal.financialLink?.startingAmount
          ? String(editingGoal.financialLink.startingAmount)
          : ''
      );
      setDeadline(editingGoal.deadline ? editingGoal.deadline.slice(0, 10) : addDays(today, 180));
      setPriority(editingGoal.priority ?? 'high');
      setIsFocus(Boolean(editingGoal.isFocus));
      setDescription(editingGoal.description ?? '');
      setLinkedAccountIds(editingGoal.financialLink?.linkedAccountIds ?? []);
      setLinkedSipIds(editingGoal.financialLink?.linkedSipIds ?? []);
    } else {
      setTitle('');
      setTargetAmountStr('');
      setStartingAmountStr('');
      setDeadline(addDays(today, 180));
      setPriority('high');
      setIsFocus(false);
      setDescription('');
      setLinkedAccountIds([]);
      setLinkedSipIds([]);
    }
    setSaving(false);
  }, [visible, editingGoal]);

  const toggleId = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const parsedTarget = Number.parseFloat(targetAmountStr);
  const canSave = title.trim().length > 0 && Number.isFinite(parsedTarget) && parsedTarget > 0;

  const handleSave = async () => {
    if (!canSave || saving) return;
    const today = getIstIsoDate();
    const cleanDeadline = /^\d{4}-\d{2}-\d{2}$/.test(deadline.trim())
      ? deadline.trim()
      : addDays(today, 180);
    const parsedStarting = Number.parseFloat(startingAmountStr);
    const startingAmount =
      Number.isFinite(parsedStarting) && parsedStarting > 0 ? parsedStarting : 0;

    const financialLink = {
      type: 'savings_target' as const,
      targetAmount: parsedTarget,
      startingAmount,
      linkedAccountIds: linkedAccountIds.length > 0 ? linkedAccountIds : undefined,
      linkedSipIds: linkedSipIds.length > 0 ? linkedSipIds : undefined,
    };

    setSaving(true);
    try {
      if (editingGoal) {
        await editGoal(editingGoal.id, {
          title: title.trim(),
          description: description.trim() || undefined,
          areaOfLife: 'finance',
          priority,
          deadline: cleanDeadline,
          isFocus,
          financialLink,
        });
        notifier.success('Savings goal updated');
      } else {
        await createGoal({
          title: title.trim(),
          description: description.trim() || undefined,
          areaOfLife: 'finance',
          priority,
          startDate: today,
          deadline: cleanDeadline,
          milestones: [],
          isFocus,
          financialLink,
        });
        notifier.success('Savings goal created');
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined
      );
      onClose();
    } catch (err) {
      Alert.alert(
        'Save Error',
        err instanceof Error ? err.message : 'Failed to save savings goal.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!editingGoal || saving) return;
    Alert.alert('Delete Savings Goal', `Delete "${editingGoal.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setSaving(true);
          void deleteGoal(editingGoal.id)
            .then(() => {
              notifier.info('Savings goal deleted');
              onClose();
            })
            .finally(() => setSaving(false));
        },
      },
    ]);
  };

  const inputStyle = [
    styles.input,
    {
      borderColor: tokens.border,
      backgroundColor: tokens.background,
      color: tokens.foreground,
    },
  ];
  const todayIso = getIstIsoDate();

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={editingGoal ? 'Edit Savings Goal' : 'New Savings Goal'}
      subtitle="Track target corpus, linked balances & deposit logs"
      footer={
        <View style={styles.footerRow}>
          {editingGoal ? (
            <Pressable
              onPress={handleDelete}
              accessibilityRole="button"
              accessibilityLabel="Delete savings goal"
              style={[
                styles.delBtn,
                { borderColor: tokens.destructive, backgroundColor: tokens.card },
              ]}
            >
              <Trash2 size={18} color={tokens.destructive} />
            </Pressable>
          ) : null}
          <Button
            label={saving ? 'Saving...' : editingGoal ? 'Save Goal' : 'Create Goal'}
            onPress={() => void handleSave()}
            loading={saving}
            disabled={!canSave}
            fullWidth={!editingGoal}
            style={editingGoal ? styles.flex1 : undefined}
          />
        </View>
      }
    >
      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Goal Name</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Emergency Fund, Japan Trip, MacBook"
          placeholderTextColor={tokens.mutedForeground}
          style={inputStyle}
        />
      </View>

      <View style={styles.rowGap}>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Target Amount (₹)</Text>
          <TextInput
            value={targetAmountStr}
            onChangeText={setTargetAmountStr}
            keyboardType="decimal-pad"
            placeholder="150000"
            placeholderTextColor={tokens.mutedForeground}
            style={inputStyle}
          />
        </View>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Starting Base (₹)</Text>
          <TextInput
            value={startingAmountStr}
            onChangeText={setStartingAmountStr}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={tokens.mutedForeground}
            style={inputStyle}
          />
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>
          Target Date (YYYY-MM-DD)
        </Text>
        <TextInput
          value={deadline}
          onChangeText={setDeadline}
          placeholder="2027-06-30"
          placeholderTextColor={tokens.mutedForeground}
          style={inputStyle}
        />
        <View style={styles.chipWrap}>
          <Chip label="+90 days" onPress={() => setDeadline(addDays(todayIso, 90))} />
          <Chip label="+180 days" onPress={() => setDeadline(addDays(todayIso, 180))} />
          <Chip label="+1 year" onPress={() => setDeadline(addDays(todayIso, 365))} />
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Priority & Focus</Text>
        <View style={styles.chipWrap}>
          {PRIORITIES.map((p) => (
            <Chip
              key={p}
              label={PRIORITY_LABELS[p].replace(' Priority', '')}
              selected={priority === p}
              onPress={() => setPriority(p)}
            />
          ))}
          <Chip
            label={isFocus ? 'Focus Goal' : 'Pin as Focus'}
            selected={isFocus}
            color={tokens.warning}
            icon={
              <Star
                size={13}
                color={isFocus ? tokens.primaryForeground : tokens.warning}
                fill={isFocus ? tokens.primaryForeground : 'transparent'}
              />
            }
            onPress={() => setIsFocus((v) => !v)}
          />
        </View>
      </View>

      {activeAccounts.length > 0 ? (
        <View style={styles.field}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>
            Link Dedicated Accounts (Optional — adds live balance)
          </Text>
          <View style={styles.chipWrap}>
            {activeAccounts.map((acc) => (
              <Chip
                key={acc.id}
                label={acc.name}
                selected={linkedAccountIds.includes(acc.id)}
                onPress={() => toggleId(linkedAccountIds, acc.id, setLinkedAccountIds)}
              />
            ))}
          </View>
        </View>
      ) : null}

      {activeSips.length > 0 ? (
        <View style={styles.field}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>
            Link SIP Plans (Optional — adds corpus value)
          </Text>
          <View style={styles.chipWrap}>
            {activeSips.map((sip) => (
              <Chip
                key={sip.id}
                label={sip.name}
                selected={linkedSipIds.includes(sip.id)}
                onPress={() => toggleId(linkedSipIds, sip.id, setLinkedSipIds)}
              />
            ))}
          </View>
        </View>
      ) : null}

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Notes (Optional)</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="Purpose or milestone notes"
          placeholderTextColor={tokens.mutedForeground}
          multiline
          numberOfLines={2}
          style={[inputStyle, styles.multiline]}
        />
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
  multiline: { minHeight: 60, textAlignVertical: 'top' },
  rowGap: { flexDirection: 'row', gap: 10 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
