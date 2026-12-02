import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Archive, Calendar, Flame, Star, Trash2 } from 'lucide-react-native';
import {
  formatHumanDate,
  getIstIsoDate,
  parseTaskNaturalLanguage,
  type Priority,
  type Task,
  type TaskFormData,
} from '@habitflow/core';
import { useTaskStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ModalSheet } from '../ui';

export interface TaskFormSheetProps {
  visible: boolean;
  editingTask: Task | null;
  onClose: () => void;
  onSave: (data: TaskFormData, editingId?: string) => Promise<void> | void;
  onDelete?: (id: string) => Promise<void> | void;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function resolveDueDateInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (ISO_DATE_RE.test(trimmed)) return trimmed;
  const parsed = parseTaskNaturalLanguage(`task ${trimmed}`);
  return parsed.dueDate ?? null;
}

function getTomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function TaskFormSheet({
  visible,
  editingTask,
  onClose,
  onSave,
  onDelete,
}: TaskFormSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const archiveTask = useTaskStore((s) => s.archiveTask);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [dueInput, setDueInput] = useState('');
  const [isUrgent, setIsUrgent] = useState(false);
  const [isImportant, setIsImportant] = useState(false);
  const [recurrence, setRecurrence] = useState<'none' | 'daily' | 'weekly' | 'monthly'>('none');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description ?? '');
      setNotes(editingTask.notes ?? '');
      setPriority(editingTask.priority);
      setDueInput(editingTask.due_date ? editingTask.due_date.slice(0, 10) : '');
      setIsUrgent(Boolean(editingTask.isUrgent));
      setIsImportant(Boolean(editingTask.isImportant));
      const r = editingTask.recurrenceRule;
      setRecurrence(r === 'daily' || r === 'weekly' || r === 'monthly' ? r : 'none');
    } else {
      setTitle('');
      setDescription('');
      setNotes('');
      setPriority('medium');
      setDueInput('');
      setIsUrgent(false);
      setIsImportant(false);
      setRecurrence('none');
    }
  }, [visible, editingTask]);

  const parsedDueDate = useMemo(() => resolveDueDateInput(dueInput), [dueInput]);

  const handleSubmit = async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle || saving) return;
    setSaving(true);
    try {
      await onSave(
        {
          title: cleanTitle,
          description: description.trim() || undefined,
          notes: notes.trim() || undefined,
          priority,
          due_date: parsedDueDate ?? undefined,
          isUrgent,
          isImportant,
          recurrenceRule: recurrence === 'none' ? undefined : recurrence,
        },
        editingTask?.id
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingTask || !onDelete || saving) return;
    setSaving(true);
    try {
      await onDelete(editingTask.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = [
    styles.input,
    {
      backgroundColor: tokens.muted,
      borderColor: tokens.border,
      color: tokens.foreground,
    },
  ];

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={editingTask ? 'Edit Task' : 'New Task'}
      subtitle="Supports natural dates like 'tomorrow' or 'next friday'"
      footer={
        <View style={styles.footerRow}>
          {editingTask && onDelete ? (
            <Button
              label="Delete"
              variant="destructive"
              size="md"
              leftIcon={<Trash2 size={16} color="#ffffff" />}
              onPress={() => void handleDelete()}
              disabled={saving}
            />
          ) : null}
          <Button
            label={editingTask ? 'Save Changes' : 'Create Task'}
            variant="primary"
            size="md"
            loading={saving}
            disabled={!title.trim()}
            onPress={() => void handleSubmit()}
            style={styles.saveBtn}
          />
        </View>
      }
    >
      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Title</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="What needs to get done?"
          placeholderTextColor={tokens.mutedForeground}
          style={inputStyle}
          autoFocus={!editingTask}
        />
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Priority</Text>
        <View style={styles.chipRow}>
          <Chip
            label="High"
            selected={priority === 'high'}
            color={tokens.destructive}
            onPress={() => setPriority('high')}
          />
          <Chip
            label="Medium"
            selected={priority === 'medium'}
            color={tokens.warning}
            onPress={() => setPriority('medium')}
          />
          <Chip
            label="Low"
            selected={priority === 'low'}
            color={tokens.info}
            onPress={() => setPriority('low')}
          />
        </View>
      </View>

      <View style={styles.field}>
        <View style={styles.labelRow}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Due Date</Text>
          {parsedDueDate ? (
            <View style={[styles.parsedBadge, { backgroundColor: `${tokens.primary}20` }]}>
              <Calendar size={11} color={tokens.primary} />
              <Text style={[styles.parsedText, { color: tokens.primary }]}>
                {formatHumanDate(parsedDueDate)} ({parsedDueDate})
              </Text>
            </View>
          ) : null}
        </View>
        <TextInput
          value={dueInput}
          onChangeText={setDueInput}
          placeholder="e.g. tomorrow, next friday, or 2026-12-15"
          placeholderTextColor={tokens.mutedForeground}
          style={inputStyle}
        />
        <View style={styles.chipRow}>
          <Chip label="Today" onPress={() => setDueInput(getIstIsoDate())} />
          <Chip label="Tomorrow" onPress={() => setDueInput(getTomorrowIso())} />
          {dueInput ? <Chip label="Clear" onPress={() => setDueInput('')} /> : null}
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Eisenhower Matrix</Text>
        <View style={styles.chipRow}>
          <Chip
            label="Urgent"
            selected={isUrgent}
            color={tokens.destructive}
            icon={<Flame size={13} color={isUrgent ? tokens.primaryForeground : tokens.destructive} />}
            onPress={() => setIsUrgent((v) => !v)}
          />
          <Chip
            label="Important"
            selected={isImportant}
            color={tokens.warning}
            icon={<Star size={13} color={isImportant ? tokens.primaryForeground : tokens.warning} />}
            onPress={() => setIsImportant((v) => !v)}
          />
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Repeat</Text>
        <View style={styles.chipRow}>
          {(['none', 'daily', 'weekly', 'monthly'] as const).map((freq) => (
            <Chip key={freq} label={freq === 'none' ? 'Once' : freq} selected={recurrence === freq} onPress={() => setRecurrence(freq)} />
          ))}
        </View>
      </View>

      {editingTask ? (
        <Button label="Archive Task" variant="secondary" leftIcon={<Archive size={14} color={tokens.mutedForeground} />} onPress={() => void archiveTask(editingTask.id).then(onClose)} />
      ) : null}

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Description</Text>
        <TextInput value={description} onChangeText={setDescription} placeholder="Optional details..." placeholderTextColor={tokens.mutedForeground} multiline numberOfLines={2} style={[inputStyle, styles.multiline]} />
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Quick Notes</Text>
        <TextInput value={notes} onChangeText={setNotes} placeholder="Links, checklists, or reminders..." placeholderTextColor={tokens.mutedForeground} multiline numberOfLines={2} style={[inputStyle, styles.multiline]} />
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  parsedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADII.full,
  },
  parsedText: {
    fontSize: 11,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    fontSize: 14,
  },
  multiline: {
    minHeight: 68,
    textAlignVertical: 'top',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  saveBtn: {
    flex: 1,
  },
});
