import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Archive, Star, Trash2 } from 'lucide-react-native';
import {
  AREA_LABELS,
  getIstIsoDate,
  PRIORITY_LABELS,
  STATUS_LABELS,
  type AreaOfLife,
  type Goal,
  type GoalFormData,
  type GoalStatus,
  type Priority,
} from '@habitflow/core';
import { useGoalStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ModalSheet } from '../ui';

export interface GoalFormSheetProps {
  visible: boolean;
  editingGoal: Goal | null;
  onClose: () => void;
  onSave: (
    data: GoalFormData & { status: GoalStatus },
    editingId?: string
  ) => Promise<void> | void;
  onDelete?: (id: string) => Promise<void> | void;
}

const AREAS: AreaOfLife[] = [
  'health',
  'career',
  'finance',
  'personal_growth',
  'relationships',
  'fun',
];

const PRIORITIES: Priority[] = ['high', 'medium', 'low'];
const STATUSES: GoalStatus[] = ['not_started', 'in_progress', 'completed', 'on_hold'];

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function GoalFormSheet({
  visible,
  editingGoal,
  onClose,
  onSave,
  onDelete,
}: GoalFormSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const editGoal = useGoalStore((s) => s.editGoal);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [areaOfLife, setAreaOfLife] = useState<AreaOfLife>('health');
  const [priority, setPriority] = useState<Priority>('medium');
  const [status, setStatus] = useState<GoalStatus>('in_progress');
  const [deadline, setDeadline] = useState('');
  const [isFocus, setIsFocus] = useState(false);
  const [financialTarget, setFinancialTarget] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingGoal) {
      setTitle(editingGoal.title);
      setDescription(editingGoal.description ?? '');
      setAreaOfLife(editingGoal.areaOfLife);
      setPriority(editingGoal.priority);
      setStatus(editingGoal.status);
      setDeadline(editingGoal.deadline ? editingGoal.deadline.slice(0, 10) : '');
      setIsFocus(Boolean(editingGoal.isFocus));
      setFinancialTarget(
        editingGoal.financialLink?.targetAmount ? String(editingGoal.financialLink.targetAmount) : ''
      );
    } else {
      setTitle('');
      setDescription('');
      setAreaOfLife('health');
      setPriority('medium');
      setStatus('in_progress');
      setDeadline(addDaysIso(90));
      setIsFocus(false);
      setFinancialTarget('');
    }
    setSaving(false);
  }, [visible, editingGoal]);

  const handleSubmit = async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle || saving) return;
    setSaving(true);
    try {
      const cleanDeadline = /^\d{4}-\d{2}-\d{2}$/.test(deadline.trim())
        ? deadline.trim()
        : addDaysIso(90);
      const parsedFinTarget = Number.parseFloat(financialTarget);
      await onSave(
        {
          title: cleanTitle,
          description: description.trim() || undefined,
          areaOfLife,
          priority,
          status,
          startDate: editingGoal?.startDate ?? getIstIsoDate(),
          deadline: cleanDeadline,
          milestones: [],
          isFocus,
          financialLink:
            Number.isFinite(parsedFinTarget) && parsedFinTarget > 0
              ? {
                  type: editingGoal?.financialLink?.type ?? 'savings_target',
                  targetAmount: parsedFinTarget,
                }
              : editingGoal?.financialLink,
        },
        editingGoal?.id
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingGoal || !onDelete || saving) return;
    setSaving(true);
    try {
      await onDelete(editingGoal.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = [
    styles.input,
    { backgroundColor: tokens.background, borderColor: tokens.border, color: tokens.foreground },
  ];

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={editingGoal ? 'Edit Goal' : 'New Goal'}
      subtitle="Define a clear target, area of life & deadline"
      footer={
        <View style={styles.footerRow}>
          {editingGoal && onDelete ? (
            <Button
              label="Delete"
              variant="destructive"
              leftIcon={<Trash2 size={15} color="#ffffff" />}
              onPress={() => void handleDelete()}
              disabled={saving}
            />
          ) : null}
          <Button
            label={editingGoal ? 'Save Changes' : 'Create Goal'}
            variant="primary"
            onPress={() => void handleSubmit()}
            loading={saving}
            disabled={!title.trim()}
            style={styles.flexBtn}
          />
        </View>
      }
    >
      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Goal Title</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Reach 72kg lean, Save ₹3L emergency fund"
          placeholderTextColor={tokens.mutedForeground}
          style={inputStyle}
        />
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Description</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="Why this matters & success criteria"
          placeholderTextColor={tokens.mutedForeground}
          multiline
          numberOfLines={2}
          style={[inputStyle, styles.multiline]}
        />
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Area of Life</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {AREAS.map((area) => (
            <Chip
              key={area}
              label={AREA_LABELS[area]}
              selected={areaOfLife === area}
              onPress={() => setAreaOfLife(area)}
            />
          ))}
        </ScrollView>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Priority</Text>
        <View style={styles.chipWrap}>
          {PRIORITIES.map((p) => (
            <Chip
              key={p}
              label={PRIORITY_LABELS[p].replace(' Priority', '')}
              selected={priority === p}
              onPress={() => setPriority(p)}
            />
          ))}
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Status</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {STATUSES.map((s) => (
            <Chip
              key={s}
              label={STATUS_LABELS[s]}
              selected={status === s}
              onPress={() => setStatus(s)}
            />
          ))}
        </ScrollView>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Deadline (YYYY-MM-DD)</Text>
        <TextInput
          value={deadline}
          onChangeText={setDeadline}
          placeholder="2026-12-31"
          placeholderTextColor={tokens.mutedForeground}
          style={inputStyle}
        />
        <View style={styles.chipWrap}>
          <Chip label="+30 days" onPress={() => setDeadline(addDaysIso(30))} />
          <Chip label="+90 days" onPress={() => setDeadline(addDaysIso(90))} />
          <Chip label="+180 days" onPress={() => setDeadline(addDaysIso(180))} />
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>
          Financial Savings Target ₹ (Optional)
        </Text>
        <TextInput
          value={financialTarget}
          onChangeText={setFinancialTarget}
          keyboardType="decimal-pad"
          placeholder="e.g. 100000"
          placeholderTextColor={tokens.mutedForeground}
          style={inputStyle}
        />
      </View>

      <View style={styles.focusRow}>
        <Chip
          label={isFocus ? 'Focus Goal (Pinned to Hero)' : 'Mark as Focus Goal'}
          selected={isFocus}
          color={tokens.warning}
          icon={
            <Star
              size={14}
              color={isFocus ? tokens.primaryForeground : tokens.warning}
              fill={isFocus ? tokens.primaryForeground : 'transparent'}
            />
          }
          onPress={() => setIsFocus((prev) => !prev)}
        />
        {editingGoal ? (
          <Button
            label="Archive Goal"
            variant="secondary"
            size="sm"
            leftIcon={<Archive size={14} color={tokens.mutedForeground} />}
            onPress={() => void editGoal(editingGoal.id, { archived: true }).then(onClose)}
          />
        ) : null}
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  field: { gap: SPACING.xs + 2 },
  label: { fontSize: 12, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 14,
  },
  multiline: { minHeight: 64, textAlignVertical: 'top' },
  chipRow: { flexDirection: 'row', gap: SPACING.sm },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  focusRow: { flexDirection: 'row', paddingTop: SPACING.xs },
  footerRow: { flexDirection: 'row', gap: SPACING.sm },
  flexBtn: { flex: 1 },
});
