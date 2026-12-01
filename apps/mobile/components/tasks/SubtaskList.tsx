import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Check, Plus } from 'lucide-react-native';
import type { Task } from '@habitflow/core';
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
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
        return (
          <Pressable
            key={sub.id}
            onPress={() => onToggleSubtask(sub.id, subDone)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: subDone }}
            style={styles.row}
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
    gap: 10,
    paddingVertical: 2,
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
