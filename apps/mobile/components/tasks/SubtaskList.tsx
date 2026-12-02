import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Check, Pencil, Plus, Trash2 } from 'lucide-react-native';
import type { Task } from '@habitflow/core';
import { useTaskStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';

export interface SubtaskListProps {
  parentId: string;
  subtasks: Task[];
  onToggleSubtask: (id: string, currentlyDone: boolean) => void;
  onAddSubtask: (parentId: string, title: string) => Promise<void> | void;
}

export function SubtaskList({
  parentId,
  subtasks,
  onToggleSubtask,
  onAddSubtask,
}: SubtaskListProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const editTask = useTaskStore((s) => s.editTask);
  const deleteTask = useTaskStore((s) => s.deleteTask);
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const handleSaveEdit = async () => {
    if (!editingSubId) return;
    const trimmed = editingTitle.trim();
    if (trimmed) {
      await editTask(editingSubId, { title: trimmed });
    }
    setEditingSubId(null);
    setEditingTitle('');
  };

  const handleSubmit = async () => {
    const trimmed = draft.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onAddSubtask(parentId, trimmed);
      setDraft('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.list, { backgroundColor: tokens.muted }]}>
      {subtasks.map((sub) => {
        const subDone = sub.status === 'done';
        if (editingSubId === sub.id) {
          return (
            <View key={sub.id} style={[styles.inputRow, { borderColor: tokens.primary, backgroundColor: tokens.card }]}>
              <TextInput
                value={editingTitle}
                onChangeText={setEditingTitle}
                onSubmitEditing={() => void handleSaveEdit()}
                autoFocus
                style={[styles.input, { color: tokens.foreground }]}
              />
              <Pressable onPress={() => void handleSaveEdit()} style={[styles.addBtn, { backgroundColor: tokens.primary }]}>
                <Text style={[styles.addBtnText, { color: tokens.primaryForeground }]}>Save</Text>
              </Pressable>
            </View>
          );
        }
        return (
          <View key={sub.id} style={styles.row}>
            <Pressable
              onPress={() => onToggleSubtask(sub.id, subDone)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: subDone }}
              style={styles.rowMain}
            >
              <View
                style={[
                  styles.checkbox,
                  {
                    backgroundColor: subDone ? tokens.primary : 'transparent',
                    borderColor: subDone ? tokens.primary : tokens.mutedForeground,
                  },
                ]}
              >
                {subDone ? (
                  <Check size={11} color={tokens.primaryForeground} strokeWidth={3} />
                ) : null}
              </View>
              <Text
                style={[
                  styles.title,
                  {
                    color: subDone ? tokens.mutedForeground : tokens.foreground,
                    textDecorationLine: subDone ? 'line-through' : 'none',
                  },
                ]}
                numberOfLines={2}
              >
                {sub.title}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setEditingSubId(sub.id);
                setEditingTitle(sub.title);
              }}
              hitSlop={8}
            >
              <Pencil size={13} color={tokens.mutedForeground} />
            </Pressable>
            <Pressable onPress={() => void deleteTask(sub.id)} hitSlop={8}>
              <Trash2 size={13} color={tokens.mutedForeground} />
            </Pressable>
          </View>
        );
      })}

      <View
        style={[
          styles.inputRow,
          { borderColor: tokens.border, backgroundColor: tokens.card },
        ]}
      >
        <Plus size={14} color={tokens.mutedForeground} />
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={() => void handleSubmit()}
          placeholder="+ Add subtask"
          placeholderTextColor={tokens.mutedForeground}
          returnKeyType="done"
          style={[styles.input, { color: tokens.foreground }]}
        />
        {draft.trim().length > 0 ? (
          <Pressable
            onPress={() => void handleSubmit()}
            style={[styles.addBtn, { backgroundColor: tokens.primary }]}
            accessibilityRole="button"
            accessibilityLabel="Save subtask"
          >
            <Text style={[styles.addBtnText, { color: tokens.primaryForeground }]}>
              Add
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: SPACING.cardPadding,
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  input: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 2,
  },
  addBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.sm,
  },
  addBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
