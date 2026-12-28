import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Check, X } from 'lucide-react-native';
import { formatPreviousSetLabel, type DraftSet, type PreviousSetEntry } from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';

export function GymSetRow({
  exerciseName,
  set,
  setIdx,
  previous,
  canRemove,
  highlighted,
  onToggleWarmup,
  onChangeWeight,
  onChangeReps,
  onToggleCompleted,
  onRemove,
}: {
  exerciseName: string;
  set: DraftSet;
  setIdx: number;
  previous: PreviousSetEntry | null;
  canRemove: boolean;
  highlighted?: boolean;
  onToggleWarmup: () => void;
  onChangeWeight: (raw: string) => void;
  onChangeReps: (raw: string) => void;
  onToggleCompleted: () => void;
  onRemove: () => void;
}): React.JSX.Element {
  const { tokens } = useAppTheme();
  const prevLabel = formatPreviousSetLabel(previous);

  return (
    <View
      style={[
        styles.wrapper,
        set.completed ? { backgroundColor: `${tokens.primary}12`, borderColor: `${tokens.primary}35` } : { borderColor: 'transparent' },
        highlighted ? { borderColor: tokens.destructive, backgroundColor: `${tokens.destructive}12` } : undefined,
      ]}
    >
      <View style={styles.topRow}>
        <Pressable
          onPress={onToggleWarmup}
          accessibilityRole="button"
          accessibilityLabel={`${exerciseName} Set ${setIdx + 1} ${set.isWarmup ? 'warm-up' : 'working'} toggle`}
          style={[
            styles.setTag,
            set.isWarmup
              ? { backgroundColor: `${tokens.warning}22`, borderColor: `${tokens.warning}60` }
              : { backgroundColor: tokens.muted, borderColor: tokens.border },
          ]}
        >
          <Text
            style={[
              styles.setTagText,
              { color: set.isWarmup ? tokens.warning : tokens.foreground },
            ]}
          >
            {set.isWarmup ? 'W' : `#${setIdx + 1}`}
          </Text>
        </Pressable>

        <Text style={[styles.prevText, { color: tokens.mutedForeground }]} numberOfLines={1}>
          Prev: {prevLabel}
        </Text>

        {canRemove ? (
          <Pressable
            onPress={onRemove}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${exerciseName} set ${setIdx + 1}`}
          >
            <X size={14} color={tokens.mutedForeground} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.inputRow}>
        <View style={styles.fieldGroup}>
          <TextInput
            value={set.weightInput}
            onChangeText={onChangeWeight}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={tokens.mutedForeground}
            accessibilityLabel={`${exerciseName} set ${setIdx + 1} weight in kg`}
            style={[
              styles.setInput,
              {
                borderColor: tokens.border,
                color: tokens.foreground,
                backgroundColor: tokens.card,
              },
            ]}
          />
          <Text style={[styles.unit, { color: tokens.mutedForeground }]}>kg</Text>
        </View>

        <View style={styles.fieldGroup}>
          <TextInput
            value={set.repsInput}
            onChangeText={onChangeReps}
            keyboardType="number-pad"
            placeholder="reps"
            placeholderTextColor={tokens.mutedForeground}
            accessibilityLabel={`${exerciseName} set ${setIdx + 1} reps`}
            style={[
              styles.setInput,
              {
                borderColor: tokens.border,
                color: tokens.foreground,
                backgroundColor: tokens.card,
              },
            ]}
          />
          <Text style={[styles.unit, { color: tokens.mutedForeground }]}>reps</Text>
        </View>

        <Pressable
          onPress={onToggleCompleted}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: set.completed }}
          accessibilityLabel={`Mark ${exerciseName} ${set.isWarmup ? 'warm-up' : 'working'} set ${setIdx + 1} completed`}
          hitSlop={6}
          style={[
            styles.checkbox,
            set.completed
              ? { backgroundColor: tokens.primary, borderColor: tokens.primary }
              : { backgroundColor: tokens.card, borderColor: tokens.border },
          ]}
        >
          {set.completed ? <Check size={16} color={tokens.primaryForeground} strokeWidth={3} /> : null}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.xs + 2,
    paddingVertical: SPACING.xs + 2,
    gap: 6,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  setTag: {
    minWidth: 32,
    height: 24,
    paddingHorizontal: 6,
    borderRadius: RADII.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setTagText: { fontSize: 11, fontWeight: '700' },
  prevText: { flex: 1, fontSize: 11, fontWeight: '500' },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  fieldGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  setInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: 6,
    paddingHorizontal: 8,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '600',
  },
  unit: { fontSize: 12, fontWeight: '500' },
  checkbox: {
    width: 34,
    height: 34,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
