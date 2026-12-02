import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Coffee,
  Edit3,
  Snowflake,
  Timer,
  Trash2,
} from 'lucide-react-native';
import type { Habit } from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, ModalSheet } from '../ui';

export interface HabitActionSheetProps {
  visible: boolean;
  habit: Habit;
  initialNote?: string;
  onClose: () => void;
  onRestDay: () => void;
  onFreeze: () => void;
  onUrgeSurf: () => void;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onSaveNote: (note: string) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}

export function HabitActionSheet({
  visible,
  habit,
  initialNote = '',
  onClose,
  onRestDay,
  onFreeze,
  onUrgeSurf,
  onEdit,
  onArchive,
  onDelete,
  onSaveNote,
  onMoveUp,
  onMoveDown,
}: HabitActionSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const [note, setNote] = useState(initialNote);

  useEffect(() => {
    if (visible) setNote(initialNote);
  }, [visible, initialNote]);

  const confirmDelete = () => {
    Alert.alert('Delete Habit', `Permanently delete "${habit.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: onDelete },
    ]);
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={habit.icon ? `${habit.icon} ${habit.name}` : habit.name}
      subtitle="Quick habit actions, note & order"
    >
      <View style={styles.noteCard}>
        <Text style={[styles.noteLabel, { color: tokens.mutedForeground }]}>Today&apos;s Note</Text>
        <View style={styles.noteRow}>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Add reflection or progress note..."
            placeholderTextColor={tokens.mutedForeground}
            style={[
              styles.noteInput,
              { backgroundColor: tokens.background, borderColor: tokens.border, color: tokens.foreground },
            ]}
          />
          <Button label="Save" size="sm" onPress={() => onSaveNote(note)} />
        </View>
      </View>

      <View style={styles.actionsList}>
        <ActionRow icon={<Coffee size={18} color={tokens.rest} />} label="Rest Day" hint="Pause without breaking streak" onPress={onRestDay} />
        <ActionRow icon={<Snowflake size={18} color={tokens.info} />} label="Freeze Streak" hint="Protect today's streak with a freeze" onPress={onFreeze} />
        <ActionRow icon={<Timer size={18} color={tokens.warning} />} label="10-Min Urge Surf" hint="Start a 10-minute urge timer" onPress={onUrgeSurf} />
        <ActionRow icon={<Edit3 size={18} color={tokens.primary} />} label="Edit Habit" hint="Schedule, stack trigger, or quit config" onPress={onEdit} />
        {onMoveUp || onMoveDown ? (
          <View style={styles.orderRow}>
            {onMoveUp ? (
              <Button label="Move Up" size="sm" variant="secondary" leftIcon={<ArrowUp size={14} color={tokens.foreground} />} onPress={onMoveUp} style={styles.flex1} />
            ) : null}
            {onMoveDown ? (
              <Button label="Move Down" size="sm" variant="secondary" leftIcon={<ArrowDown size={14} color={tokens.foreground} />} onPress={onMoveDown} style={styles.flex1} />
            ) : null}
          </View>
        ) : null}
        <ActionRow icon={<Archive size={18} color={tokens.mutedForeground} />} label="Archive Habit" hint="Hide from active list (recoverable)" onPress={onArchive} />
        <ActionRow icon={<Trash2 size={18} color={tokens.destructive} />} label="Delete Permanently" hint="Remove habit completely" destructive onPress={confirmDelete} />
      </View>
    </ModalSheet>
  );
}

function ActionRow({
  icon,
  label,
  hint,
  destructive = false,
  onPress,
}: {
  icon: React.ReactNode;
  label: string;
  hint: string;
  destructive?: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const { tokens } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: tokens.accent }}
      style={[styles.actionRow, { backgroundColor: tokens.background, borderColor: tokens.border }]}
    >
      <View style={[styles.actionIcon, { backgroundColor: tokens.muted }]}>{icon}</View>
      <View style={styles.actionText}>
        <Text style={[styles.actionLabel, { color: destructive ? tokens.destructive : tokens.foreground }]}>{label}</Text>
        <Text style={[styles.actionHint, { color: tokens.mutedForeground }]}>{hint}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  noteCard: { gap: 6, marginBottom: 4 },
  noteLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  noteRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  noteInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 10,
    height: 40,
    fontSize: 13,
  },
  actionsList: { gap: SPACING.sm },
  orderRow: { flexDirection: 'row', gap: 8 },
  flex1: { flex: 1 },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADII.lg,
    borderWidth: 1,
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { flex: 1, gap: 2 },
  actionLabel: { fontSize: 14, fontWeight: '700' },
  actionHint: { fontSize: 12 },
});
