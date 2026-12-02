import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { FitnessGoalType } from '@habitflow/core';
import { useFitnessStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ModalSheet } from '../ui';

const GOALS: Array<{ id: FitnessGoalType; label: string }> = [
  { id: 'fat_loss', label: 'Fat Loss' },
  { id: 'recomposition', label: 'Recomp' },
  { id: 'muscle_gain', label: 'Muscle Gain' },
  { id: 'maintenance', label: 'Maintain' },
];

export function FitnessProfileSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}): React.JSX.Element {
  const { tokens } = useAppTheme();
  const profile = useFitnessStore((s) => s.profile);
  const upsertProfile = useFitnessStore((s) => s.upsertProfile);

  const [calories, setCalories] = useState('2200');
  const [protein, setProtein] = useState('140');
  const [water, setWater] = useState('3000');
  const [steps, setSteps] = useState('8000');
  const [sleep, setSleep] = useState('7.5');
  const [heightCm, setHeightCm] = useState('');
  const [targetWeight, setTargetWeight] = useState('');
  const [goalType, setGoalType] = useState<FitnessGoalType>('recomposition');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible || !profile) return;
    setCalories(String(profile.calorieTarget ?? 2200));
    setProtein(String(profile.proteinTargetG ?? 140));
    setWater(String(profile.waterTargetMl ?? 3000));
    setSteps(String(profile.stepsTarget ?? 8000));
    setSleep(String(profile.sleepTargetHours ?? 7.5));
    setHeightCm(profile.heightCm ? String(profile.heightCm) : '');
    setTargetWeight(profile.targetWeightKg ? String(profile.targetWeightKg) : '');
    setGoalType(profile.goalType ?? 'recomposition');
  }, [visible, profile]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await upsertProfile({
        calorieTarget: Math.max(800, Number.parseInt(calories, 10) || 2200),
        proteinTargetG: Math.max(20, Number.parseInt(protein, 10) || 140),
        waterTargetMl: Math.max(500, Number.parseInt(water, 10) || 3000),
        stepsTarget: Math.max(1000, Number.parseInt(steps, 10) || 8000),
        sleepTargetHours: Math.max(4, Number.parseFloat(sleep) || 7.5),
        heightCm: Number.parseFloat(heightCm) || profile?.heightCm || null,
        targetWeightKg: Number.parseFloat(targetWeight) || profile?.targetWeightKg || null,
        goalType,
        activityLevel: profile?.activityLevel ?? 'moderate',
        dietPreference: profile?.dietPreference ?? 'eggetarian',
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = [
    styles.input,
    { borderColor: tokens.border, backgroundColor: tokens.background, color: tokens.foreground },
  ];

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Fitness Targets & Profile"
      subtitle="Daily macro, hydration, steps & body goals"
      footer={
        <Button label={saving ? 'Saving...' : 'Save Targets'} onPress={() => void handleSave()} loading={saving} fullWidth />
      }
    >
      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Goal Mode</Text>
        <View style={styles.chipRow}>
          {GOALS.map((g) => (
            <Chip key={g.id} label={g.label} selected={goalType === g.id} onPress={() => setGoalType(g.id)} />
          ))}
        </View>
      </View>

      <View style={styles.rowGap}>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Calories (kcal)</Text>
          <TextInput value={calories} onChangeText={setCalories} keyboardType="number-pad" style={inputStyle} />
        </View>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Protein (g)</Text>
          <TextInput value={protein} onChangeText={setProtein} keyboardType="number-pad" style={inputStyle} />
        </View>
      </View>

      <View style={styles.rowGap}>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Water (ml)</Text>
          <TextInput value={water} onChangeText={setWater} keyboardType="number-pad" style={inputStyle} />
        </View>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Steps Target</Text>
          <TextInput value={steps} onChangeText={setSteps} keyboardType="number-pad" style={inputStyle} />
        </View>
      </View>

      <View style={styles.rowGap}>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Sleep (hrs)</Text>
          <TextInput value={sleep} onChangeText={setSleep} keyboardType="decimal-pad" style={inputStyle} />
        </View>
        <View style={styles.flex1}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Target Weight (kg)</Text>
          <TextInput value={targetWeight} onChangeText={setTargetWeight} keyboardType="decimal-pad" placeholder="72" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Height (cm)</Text>
        <TextInput value={heightCm} onChangeText={setHeightCm} keyboardType="number-pad" placeholder="175" placeholderTextColor={tokens.mutedForeground} style={inputStyle} />
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rowGap: { flexDirection: 'row', gap: 10 },
  flex1: { flex: 1, gap: 6 },
  input: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 15,
    fontWeight: '600',
  },
});
