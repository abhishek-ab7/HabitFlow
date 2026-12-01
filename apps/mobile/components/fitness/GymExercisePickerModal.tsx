import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Plus, Search } from 'lucide-react-native';
import {
  searchExerciseLibrary,
  type ExerciseLibraryEntry,
  type WorkoutType,
} from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, ModalSheet } from '../ui';

export interface GymExercisePickerModalProps {
  visible: boolean;
  workoutType: WorkoutType;
  onClose: () => void;
  onSelect: (entry: { name: string; defaultSets: number; defaultReps: number; defaultWeightKg: number }) => void;
}

export function GymExercisePickerModal({
  visible,
  workoutType,
  onClose,
  onSelect,
}: GymExercisePickerModalProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const [query, setQuery] = useState('');

  const results = useMemo(
    () => searchExerciseLibrary(query, workoutType),
    [query, workoutType]
  );

  const handlePick = (entry: ExerciseLibraryEntry) => {
    onSelect({
      name: entry.name,
      defaultSets: entry.defaultSets,
      defaultReps: entry.defaultReps,
      defaultWeightKg: entry.defaultWeightKg,
    });
    setQuery('');
    onClose();
  };

  const handleAddCustom = () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    onSelect({
      name: trimmed,
      defaultSets: 3,
      defaultReps: 10,
      defaultWeightKg: 20,
    });
    setQuery('');
    onClose();
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Pick Exercise"
      subtitle={`Filtered for ${workoutType.replace('_', ' ')} split`}
    >
      <View
        style={[
          styles.searchWrap,
          { backgroundColor: tokens.background, borderColor: tokens.border },
        ]}
      >
        <Search size={16} color={tokens.mutedForeground} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search bench, squat, lat pulldown..."
          placeholderTextColor={tokens.mutedForeground}
          style={[styles.searchInput, { color: tokens.foreground }]}
        />
      </View>

      {query.trim().length > 1 ? (
        <Button
          label={`Add custom "${query.trim()}"`}
          variant="secondary"
          size="sm"
          leftIcon={<Plus size={14} color={tokens.primary} />}
          onPress={handleAddCustom}
        />
      ) : null}

      <View style={styles.list}>
        {results.map((entry) => (
          <Pressable
            key={entry.name}
            onPress={() => handlePick(entry)}
            android_ripple={{ color: tokens.accent }}
            style={[
              styles.row,
              { backgroundColor: tokens.background, borderColor: tokens.border },
            ]}
          >
            <View style={styles.rowInfo}>
              <Text style={[styles.name, { color: tokens.foreground }]}>{entry.name}</Text>
              <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                {entry.muscleGroup} · {entry.defaultSets}×{entry.defaultReps}
                {entry.defaultWeightKg > 0 ? ` @ ${entry.defaultWeightKg}kg` : ''}
              </Text>
            </View>
            <Plus size={18} color={tokens.primary} />
          </Pressable>
        ))}
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 2,
  },
  list: {
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
    borderRadius: RADII.lg,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  rowInfo: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 14,
    fontWeight: '600',
  },
  meta: {
    fontSize: 12,
  },
});
