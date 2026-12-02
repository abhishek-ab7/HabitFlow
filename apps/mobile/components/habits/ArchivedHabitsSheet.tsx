import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Archive, RotateCcw, Trash2 } from 'lucide-react-native';
import type { Habit } from '@habitflow/core';
import { useHabitStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { EmptyState, ModalSheet } from '../ui';

export function ArchivedHabitsSheet({
  visible,
  archivedHabits,
  onClose,
}: {
  visible: boolean;
  archivedHabits: Habit[];
  onClose: () => void;
}): React.JSX.Element {
  const { tokens } = useAppTheme();
  const archiveHabit = useHabitStore((s) => s.archiveHabit);
  const deleteHabit = useHabitStore((s) => s.deleteHabit);

  const handleDelete = (h: Habit) => {
    Alert.alert('Delete Habit', `Permanently delete "${h.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteHabit(h.id) },
    ]);
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Archived Habits"
      subtitle={`${archivedHabits.length} archived`}
    >
      {archivedHabits.length === 0 ? (
        <EmptyState
          icon={<Archive size={24} color={tokens.primary} />}
          title="No archived habits"
          subtitle="Archived habits appear here for restore or deletion."
        />
      ) : (
        <View style={styles.list}>
          {archivedHabits.map((h) => (
            <View
              key={h.id}
              style={[styles.row, { backgroundColor: tokens.background, borderColor: tokens.border }]}
            >
              <Text style={[styles.name, { color: tokens.foreground }]} numberOfLines={1}>
                {h.icon ? `${h.icon} ` : ''}
                {h.name}
              </Text>
              <Pressable onPress={() => void archiveHabit(h.id, false)} hitSlop={8} style={styles.iconBtn}>
                <RotateCcw size={16} color={tokens.primary} />
              </Pressable>
              <Pressable onPress={() => handleDelete(h)} hitSlop={8} style={styles.iconBtn}>
                <Trash2 size={16} color={tokens.destructive} />
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: SPACING.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  name: { flex: 1, fontSize: 14, fontWeight: '700' },
  iconBtn: { padding: 4 },
});
