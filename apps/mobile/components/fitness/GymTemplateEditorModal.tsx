import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react-native';
import {
  generateUuid,
  type WorkoutTemplateFormData,
  type WorkoutType,
} from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip } from '../ui';
import { GymExercisePickerModal } from './GymExercisePickerModal';

const TEMPLATE_WORKOUT_TYPES: { id: WorkoutType; label: string }[] = [
  { id: 'push', label: 'Push' },
  { id: 'pull', label: 'Pull' },
  { id: 'legs', label: 'Legs' },
  { id: 'upper', label: 'Upper' },
  { id: 'lower', label: 'Lower' },
  { id: 'full_body', label: 'Full Body' },
  { id: 'cardio', label: 'Cardio' },
  { id: 'strength', label: 'Strength' },
];

interface EditableSet {
  id: string;
  weightInput: string;
  repsInput: string;
  isWarmup: boolean;
}

interface EditableExercise {
  id: string;
  name: string;
  notes: string;
  sets: EditableSet[];
}

function parseOptionalWeight(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function parseOptionalReps(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number.parseInt(trimmed, 10);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export function GymTemplateEditorModal({
  visible,
  modeTitle,
  initialValue,
  onClose,
  onSave,
}: {
  visible: boolean;
  modeTitle: string;
  initialValue: WorkoutTemplateFormData | null;
  onClose: () => void;
  onSave: (data: WorkoutTemplateFormData) => Promise<void>;
}): React.JSX.Element {
  const { tokens } = useAppTheme();

  const [name, setName] = useState('');
  const [workoutType, setWorkoutType] = useState<WorkoutType>('push');
  const [notes, setNotes] = useState('');
  const [exercises, setExercises] = useState<EditableExercise[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (initialValue) {
      setName(initialValue.name);
      setWorkoutType(initialValue.workoutType || 'strength');
      setNotes(initialValue.notes ?? '');
      setExercises(
        (initialValue.exercises ?? []).map((ex) => ({
          id: generateUuid(),
          name: ex.name,
          notes: ex.notes ?? '',
          sets: (ex.sets ?? []).map((st) => ({
            id: generateUuid(),
            weightInput: st.weightKg === null || st.weightKg === undefined ? '' : String(st.weightKg),
            repsInput: st.reps === null || st.reps === undefined ? '' : String(st.reps),
            isWarmup: Boolean(st.isWarmup),
          })),
        }))
      );
    } else {
      setName('');
      setWorkoutType('push');
      setNotes('');
      setExercises([]);
    }
  }, [visible, initialValue]);

  const handleAddExercise = (entry: {
    name: string;
    defaultSets: number;
    defaultReps: number;
    defaultWeightKg: number;
  }) => {
    const sets: EditableSet[] = Array.from({ length: Math.max(1, entry.defaultSets) }, () => ({
      id: generateUuid(),
      weightInput: entry.defaultWeightKg > 0 ? String(entry.defaultWeightKg) : '',
      repsInput: String(entry.defaultReps),
      isWarmup: false,
    }));
    setExercises((prev) => [...prev, { id: generateUuid(), name: entry.name, notes: '', sets }]);
  };

  const moveExercise = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= exercises.length) return;
    setExercises((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleSubmit = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        workoutType,
        notes: notes.trim() || null,
        exercises: exercises.map((ex) => ({
          name: ex.name.trim(),
          ...(ex.notes.trim() ? { notes: ex.notes.trim() } : {}),
          sets: ex.sets.map((st) => ({
            weightKg: parseOptionalWeight(st.weightInput),
            reps: parseOptionalReps(st.repsInput),
            isWarmup: st.isWarmup,
          })),
        })),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top', 'bottom']}>
        <View style={[styles.header, { borderBottomColor: tokens.border }]}>
          <Text style={[styles.title, { color: tokens.foreground }]}>{modeTitle}</Text>
          <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close template editor">
            <X size={20} color={tokens.foreground} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={styles.field}>
            <Text style={[styles.label, { color: tokens.mutedForeground }]}>Routine Name</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="e.g. Push Day"
              placeholderTextColor={tokens.mutedForeground}
              style={[styles.input, { borderColor: tokens.border, color: tokens.foreground, backgroundColor: tokens.card }]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: tokens.mutedForeground }]}>Workout Type</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {TEMPLATE_WORKOUT_TYPES.map((t) => (
                <Chip
                  key={t.id}
                  label={t.label}
                  selected={workoutType === t.id}
                  onPress={() => setWorkoutType(t.id)}
                />
              ))}
            </ScrollView>
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: tokens.mutedForeground }]}>Routine Notes (optional)</Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Tempo, cues, or rest targets"
              placeholderTextColor={tokens.mutedForeground}
              style={[styles.input, { borderColor: tokens.border, color: tokens.foreground, backgroundColor: tokens.card }]}
            />
          </View>

          <View style={styles.sectionRow}>
            <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>
              Exercises ({exercises.length})
            </Text>
            <Button
              label="Add Exercise"
              size="sm"
              variant="secondary"
              leftIcon={<Plus size={14} color={tokens.foreground} />}
              onPress={() => setPickerOpen(true)}
            />
          </View>

          {exercises.map((ex, exIdx) => (
            <View
              key={ex.id}
              style={[styles.exCard, { borderColor: tokens.border, backgroundColor: tokens.card }]}
            >
              <View style={styles.exHeader}>
                <Text style={[styles.exName, { color: tokens.foreground }]} numberOfLines={1}>
                  {exIdx + 1}. {ex.name}
                </Text>
                <View style={styles.exActions}>
                  <Pressable onPress={() => moveExercise(exIdx, -1)} disabled={exIdx === 0} hitSlop={6} accessibilityLabel={`Move ${ex.name} up`}>
                    <ArrowUp size={15} color={exIdx === 0 ? tokens.border : tokens.mutedForeground} />
                  </Pressable>
                  <Pressable onPress={() => moveExercise(exIdx, 1)} disabled={exIdx === exercises.length - 1} hitSlop={6} accessibilityLabel={`Move ${ex.name} down`}>
                    <ArrowDown size={15} color={exIdx === exercises.length - 1 ? tokens.border : tokens.mutedForeground} />
                  </Pressable>
                  <Pressable
                    onPress={() => setExercises((prev) => prev.filter((_, i) => i !== exIdx))}
                    hitSlop={6}
                    accessibilityLabel={`Remove ${ex.name}`}
                  >
                    <Trash2 size={15} color={tokens.destructive} />
                  </Pressable>
                </View>
              </View>

              <TextInput
                value={ex.notes}
                onChangeText={(val) =>
                  setExercises((prev) =>
                    prev.map((item, i) => (i === exIdx ? { ...item, notes: val } : item))
                  )
                }
                placeholder="Exercise note (optional)"
                placeholderTextColor={tokens.mutedForeground}
                style={[styles.noteInput, { borderColor: tokens.border, color: tokens.foreground, backgroundColor: tokens.background }]}
              />

              {ex.sets.map((st, setIdx) => (
                <View key={st.id} style={styles.setRow}>
                  <Pressable
                    onPress={() =>
                      setExercises((prev) =>
                        prev.map((item, i) =>
                          i !== exIdx
                            ? item
                            : {
                                ...item,
                                sets: item.sets.map((s, j) =>
                                  j === setIdx ? { ...s, isWarmup: !s.isWarmup } : s
                                ),
                              }
                        )
                      )
                    }
                    style={[
                      styles.setBadge,
                      st.isWarmup
                        ? { backgroundColor: `${tokens.warning}22`, borderColor: `${tokens.warning}60` }
                        : { backgroundColor: tokens.muted, borderColor: tokens.border },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: st.isWarmup ? tokens.warning : tokens.foreground }}>
                      {st.isWarmup ? 'W' : `#${setIdx + 1}`}
                    </Text>
                  </Pressable>

                  <TextInput
                    value={st.weightInput}
                    onChangeText={(val) =>
                      setExercises((prev) =>
                        prev.map((item, i) =>
                          i !== exIdx
                            ? item
                            : {
                                ...item,
                                sets: item.sets.map((s, j) =>
                                  j === setIdx ? { ...s, weightInput: val } : s
                                ),
                              }
                        )
                      )
                    }
                    keyboardType="decimal-pad"
                    placeholder="kg (opt)"
                    placeholderTextColor={tokens.mutedForeground}
                    style={[styles.setInput, { borderColor: tokens.border, color: tokens.foreground, backgroundColor: tokens.background }]}
                  />

                  <TextInput
                    value={st.repsInput}
                    onChangeText={(val) =>
                      setExercises((prev) =>
                        prev.map((item, i) =>
                          i !== exIdx
                            ? item
                            : {
                                ...item,
                                sets: item.sets.map((s, j) =>
                                  j === setIdx ? { ...s, repsInput: val } : s
                                ),
                              }
                        )
                      )
                    }
                    keyboardType="number-pad"
                    placeholder="reps"
                    placeholderTextColor={tokens.mutedForeground}
                    style={[styles.setInput, { borderColor: tokens.border, color: tokens.foreground, backgroundColor: tokens.background }]}
                  />

                  {ex.sets.length > 1 ? (
                    <Pressable
                      onPress={() =>
                        setExercises((prev) =>
                          prev.map((item, i) =>
                            i === exIdx
                              ? { ...item, sets: item.sets.filter((_, j) => j !== setIdx) }
                              : item
                          )
                        )
                      }
                      hitSlop={6}
                    >
                      <X size={14} color={tokens.mutedForeground} />
                    </Pressable>
                  ) : null}
                </View>
              ))}

              <Button
                label="+ Add Set"
                size="sm"
                variant="ghost"
                onPress={() =>
                  setExercises((prev) =>
                    prev.map((item, i) => {
                      if (i !== exIdx) return item;
                      const last = item.sets[item.sets.length - 1];
                      return {
                        ...item,
                        sets: [
                          ...item.sets,
                          {
                            id: generateUuid(),
                            weightInput: last?.weightInput ?? '',
                            repsInput: last?.repsInput ?? '10',
                            isWarmup: false,
                          },
                        ],
                      };
                    })
                  )
                }
              />
            </View>
          ))}
        </ScrollView>

        <View style={[styles.footer, { borderTopColor: tokens.border }]}>
          <Button label="Cancel" variant="secondary" onPress={onClose} style={styles.flexBtn} />
          <Button
            label="Save Template"
            variant="primary"
            onPress={() => void handleSubmit()}
            loading={saving}
            disabled={!name.trim()}
            style={styles.flexBtn}
          />
        </View>

        <GymExercisePickerModal
          visible={pickerOpen}
          workoutType={workoutType}
          onClose={() => setPickerOpen(false)}
          onSelect={handleAddExercise}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.pagePadding,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
  },
  title: { fontSize: 17, fontWeight: '700' },
  body: { padding: SPACING.pagePadding, gap: SPACING.md, paddingBottom: 40 },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 14,
  },
  noteInput: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 6,
    fontSize: 12,
  },
  chipRow: { flexDirection: 'row', gap: SPACING.sm },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 14, fontWeight: '700' },
  exCard: { borderWidth: 1, borderRadius: RADII.lg, padding: SPACING.sm + 2, gap: SPACING.sm },
  exHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  exName: { flex: 1, fontSize: 14, fontWeight: '700' },
  exActions: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs + 2 },
  setBadge: {
    width: 32,
    height: 30,
    borderRadius: RADII.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: 5,
    paddingHorizontal: 8,
    textAlign: 'center',
    fontSize: 13,
  },
  footer: {
    flexDirection: 'row',
    gap: SPACING.sm,
    padding: SPACING.pagePadding,
    borderTopWidth: 1,
  },
  flexBtn: { flex: 1 },
});
