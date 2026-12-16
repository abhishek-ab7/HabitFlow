import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { CheckCircle2, Dumbbell, Plus, Timer, Trash2, X } from 'lucide-react-native';
import type { WorkoutExercise, WorkoutType } from '@habitflow/core';
import {
  formatPomodoroTime,
  useFitnessStore,
  usePlatform,
  usePomodoroStore,
} from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, Chip, EmptyState, SectionHeader } from '../ui';
import { GymExercisePickerModal } from './GymExercisePickerModal';

const WORKOUT_TYPES: { id: WorkoutType; label: string }[] = [
  { id: 'push', label: 'Push' },
  { id: 'pull', label: 'Pull' },
  { id: 'legs', label: 'Legs' },
  { id: 'upper', label: 'Upper' },
  { id: 'lower', label: 'Lower' },
  { id: 'cardio', label: 'Cardio' },
  { id: 'full_body', label: 'Full Body' },
];

export function GymTab(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { notifier } = usePlatform();

  const workoutSessions = useFitnessStore((s) => s.workoutSessions);
  const logWorkout = useFitnessStore((s) => s.logWorkout);
  const deleteWorkout = useFitnessStore((s) => s.deleteWorkout);

  const startGymRestTimer = usePomodoroStore((s) => s.startGymRestTimer);
  const isRestRunning = usePomodoroStore((s) => s.isRunning && s.mode === 'gym_rest');
  const timeLeft = usePomodoroStore((s) => s.timeLeft);

  const [workoutType, setWorkoutType] = useState<WorkoutType>('push');
  const [title, setTitle] = useState('');
  const [durationMins, setDurationMins] = useState('45');
  const [exercises, setExercises] = useState<WorkoutExercise[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleAddExercise = (entry: {
    name: string;
    defaultSets: number;
    defaultReps: number;
    defaultWeightKg: number;
  }) => {
    const initialSets = Array.from({ length: Math.max(1, entry.defaultSets) }, () => ({
      reps: entry.defaultReps,
      weightKg: entry.defaultWeightKg,
    }));
    setExercises((prev) => [...prev, { name: entry.name, sets: initialSets }]);
  };

  const handleUpdateSet = (
    exIdx: number,
    setIdx: number,
    field: 'reps' | 'weightKg',
    raw: string
  ) => {
    const num = Math.max(0, parseFloat(raw) || 0);
    setExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s, j) => (j === setIdx ? { ...s, [field]: num } : s)),
        };
      })
    );
  };

  const handleAddSet = (exIdx: number) => {
    void Haptics.selectionAsync().catch(() => undefined);
    setExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx) return ex;
        const last = ex.sets[ex.sets.length - 1] ?? { reps: 10, weightKg: 20 };
        return { ...ex, sets: [...ex.sets, { reps: last.reps, weightKg: last.weightKg }] };
      })
    );
  };

  const handleRemoveSet = (exIdx: number, setIdx: number) => {
    setExercises((prev) =>
      prev.map((ex, i) =>
        i === exIdx ? { ...ex, sets: ex.sets.filter((_, j) => j !== setIdx) } : ex
      )
    );
  };

  const handleRemoveExercise = (exIdx: number) => {
    setExercises((prev) => prev.filter((_, i) => i !== exIdx));
  };

  const handleRestTimer = (exerciseName?: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    startGymRestTimer(90, exerciseName);
    notifier.info(exerciseName ? `90s Rest · ${exerciseName}` : '90s Rest timer started');
  };

  const handleFinishSession = async () => {
    if (saving || exercises.length === 0) return;
    setSaving(true);
    try {
      const splitLabel = WORKOUT_TYPES.find((t) => t.id === workoutType)?.label ?? 'Workout';
      await logWorkout({
        title: title.trim() || `${splitLabel} Session`,
        workoutType,
        durationMinutes: Math.max(5, parseInt(durationMins, 10) || 45),
        exercises,
        source: 'manual',
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      notifier.success('Workout session saved');
      setTitle('');
      setExercises([]);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <Card surface="hero" domain="fitness" style={styles.cardGap}>
        <SectionHeader
          title="Active Workout Session"
          subtitle={isRestRunning ? `Rest timer: ${formatPomodoroTime(timeLeft)}` : 'Choose split & log sets'}
          action={
            <Button
              label={isRestRunning ? formatPomodoroTime(timeLeft) : 'Rest 90s'}
              size="sm"
              variant={isRestRunning ? 'primary' : 'secondary'}
              leftIcon={<Timer size={14} color={isRestRunning ? tokens.primaryForeground : tokens.info} />}
              onPress={() => handleRestTimer()}
            />
          }
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {WORKOUT_TYPES.map((t) => (
            <Chip
              key={t.id}
              label={t.label}
              selected={workoutType === t.id}
              onPress={() => setWorkoutType(t.id)}
            />
          ))}
        </ScrollView>

        <View style={styles.metaRow}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Session title (optional)"
            placeholderTextColor={tokens.mutedForeground}
            style={[styles.input, styles.flexInput, { borderColor: tokens.border, color: tokens.foreground, backgroundColor: tokens.background }]}
          />
          <TextInput
            value={durationMins}
            onChangeText={setDurationMins}
            keyboardType="numeric"
            placeholder="45m"
            placeholderTextColor={tokens.mutedForeground}
            style={[styles.input, styles.durInput, { borderColor: tokens.border, color: tokens.foreground, backgroundColor: tokens.background }]}
          />
        </View>

        {exercises.map((ex, exIdx) => (
          <View
            key={`${ex.name}-${exIdx}`}
            style={[styles.exBox, { backgroundColor: tokens.background, borderColor: tokens.border }]}
          >
            <View style={styles.exHeader}>
              <Text style={[styles.exName, { color: tokens.foreground }]} numberOfLines={1}>
                {ex.name}
              </Text>
              <View style={styles.exActions}>
                <Pressable onPress={() => handleRestTimer(ex.name)} hitSlop={6} style={[styles.restPill, { backgroundColor: `${tokens.info}20` }]}>
                  <Timer size={12} color={tokens.info} />
                  <Text style={[styles.restPillText, { color: tokens.info }]}>90s</Text>
                </Pressable>
                <Pressable onPress={() => handleRemoveExercise(exIdx)} hitSlop={6}>
                  <X size={16} color={tokens.mutedForeground} />
                </Pressable>
              </View>
            </View>

            {ex.sets.map((s, setIdx) => (
              <View key={setIdx} style={styles.setRow}>
                <Text style={[styles.setNum, { color: tokens.mutedForeground }]}>S{setIdx + 1}</Text>
                <TextInput
                  value={String(s.reps)}
                  onChangeText={(v) => handleUpdateSet(exIdx, setIdx, 'reps', v)}
                  keyboardType="numeric"
                  style={[styles.setInput, { borderColor: tokens.border, color: tokens.foreground, backgroundColor: tokens.card }]}
                />
                <Text style={[styles.setUnit, { color: tokens.mutedForeground }]}>reps ×</Text>
                <TextInput
                  value={String(s.weightKg)}
                  onChangeText={(v) => handleUpdateSet(exIdx, setIdx, 'weightKg', v)}
                  keyboardType="decimal-pad"
                  style={[styles.setInput, { borderColor: tokens.border, color: tokens.foreground, backgroundColor: tokens.card }]}
                />
                <Text style={[styles.setUnit, { color: tokens.mutedForeground }]}>kg</Text>
                {ex.sets.length > 1 ? (
                  <Pressable onPress={() => handleRemoveSet(exIdx, setIdx)} hitSlop={6}>
                    <X size={14} color={tokens.mutedForeground} />
                  </Pressable>
                ) : null}
              </View>
            ))}

            <Button
              label="+ Add Set"
              size="sm"
              variant="ghost"
              onPress={() => handleAddSet(exIdx)}
            />
          </View>
        ))}

        <View style={styles.footerBtns}>
          <Button
            label="Add Exercise"
            size="sm"
            variant="secondary"
            leftIcon={<Plus size={14} color={tokens.foreground} />}
            onPress={() => setPickerOpen(true)}
            style={styles.flexBtn}
          />
          <Button
            label="Finish & Save"
            size="sm"
            variant="primary"
            leftIcon={<CheckCircle2 size={14} color={tokens.primaryForeground} />}
            onPress={() => void handleFinishSession()}
            loading={saving}
            disabled={exercises.length === 0}
            style={styles.flexBtn}
          />
        </View>
      </Card>

      <Card surface="card" domain="fitness" style={styles.cardGap}>
        <SectionHeader
          title={`Recent Workouts (${workoutSessions.length})`}
          subtitle="Synced workout history"
        />
        {workoutSessions.length === 0 ? (
          <EmptyState
            icon={<Dumbbell size={24} color={tokens.primary} />}
            title="No workouts logged yet"
            subtitle="Pick a split above and add exercises to record your first session."
          />
        ) : (
          workoutSessions.slice(0, 10).map((w) => {
            const totalSets = w.exercises.reduce((acc, e) => acc + e.sets.length, 0);
            return (
              <View key={w.id} style={[styles.histRow, { borderTopColor: tokens.border }]}>
                <View style={styles.histInfo}>
                  <Text style={[styles.histTitle, { color: tokens.foreground }]} numberOfLines={1}>
                    {w.title}
                  </Text>
                  <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                    {w.date.slice(0, 10)} · {w.workoutType.replace('_', ' ')} · {w.durationMinutes}m · {w.exercises.length} ex ({totalSets} sets)
                  </Text>
                </View>
                <Pressable onPress={() => void deleteWorkout(w.id)} hitSlop={8}>
                  <Trash2 size={16} color={tokens.mutedForeground} />
                </Pressable>
              </View>
            );
          })
        )}
      </Card>

      <GymExercisePickerModal
        visible={pickerOpen}
        workoutType={workoutType}
        onClose={() => setPickerOpen(false)}
        onSelect={handleAddExercise}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  cardGap: { gap: SPACING.sm + 2 },
  chipRow: { flexDirection: 'row', gap: SPACING.sm },
  metaRow: { flexDirection: 'row', gap: SPACING.sm },
  input: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    fontSize: 13,
  },
  flexInput: { flex: 1 },
  durInput: { width: 72, textAlign: 'center' },
  exBox: { borderWidth: 1, borderRadius: RADII.lg, padding: SPACING.sm + 2, gap: SPACING.sm },
  exHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  exName: { fontSize: 14, fontWeight: '700', flex: 1 },
  exActions: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  restPill: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADII.full },
  restPillText: { fontSize: 11, fontWeight: '700' },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs + 2 },
  setNum: { width: 24, fontSize: 12, fontWeight: '700' },
  setInput: { width: 58, borderWidth: 1, borderRadius: RADII.md, paddingVertical: 5, textAlign: 'center', fontSize: 13 },
  setUnit: { fontSize: 12 },
  footerBtns: { flexDirection: 'row', gap: SPACING.sm, paddingTop: SPACING.xs },
  flexBtn: { flex: 1 },
  histRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm, paddingTop: SPACING.sm + 2, borderTopWidth: 1 },
  histInfo: { flex: 1, gap: 2 },
  histTitle: { fontSize: 14, fontWeight: '600' },
  meta: { fontSize: 12, textTransform: 'capitalize' },
});
