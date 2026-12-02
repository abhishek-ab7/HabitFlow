import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Sparkles } from 'lucide-react-native';
import {
  estimateHinglishFoodMacros,
  type MealLog,
  type MealLogFormData,
  type MealType,
} from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ModalSheet } from '../ui';

export interface CustomMealModalProps {
  visible: boolean;
  onClose: () => void;
  editingMeal?: MealLog | null;
  onSubmit: (data: MealLogFormData, saveAsPreset?: boolean) => Promise<void> | void;
}

const MEAL_TYPES: { id: MealType; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snack' },
  { id: 'pre_workout', label: 'Pre-WO' },
  { id: 'post_workout', label: 'Post-WO' },
];

export function CustomMealModal({
  visible,
  onClose,
  editingMeal,
  onSubmit,
}: CustomMealModalProps): React.JSX.Element {
  const { tokens } = useAppTheme();

  const [name, setName] = useState('');
  const [calories, setCalories] = useState('');
  const [proteinG, setProteinG] = useState('');
  const [carbsG, setCarbsG] = useState('');
  const [fatG, setFatG] = useState('');
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [isJunk, setIsJunk] = useState(false);
  const [savePreset, setSavePreset] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingMeal) {
      setName(editingMeal.name);
      setCalories(String(editingMeal.calories));
      setProteinG(String(editingMeal.proteinG));
      setCarbsG(String(editingMeal.carbsG));
      setFatG(String(editingMeal.fatG));
      setMealType(editingMeal.mealType);
      setIsJunk(Boolean(editingMeal.isJunk));
      setSavePreset(false);
    } else {
      setName('');
      setCalories('');
      setProteinG('');
      setCarbsG('');
      setFatG('');
      setMealType('lunch');
      setIsJunk(false);
      setSavePreset(false);
    }
    setSaving(false);
  }, [visible, editingMeal]);

  const handleEstimate = () => {
    if (!name.trim()) return;
    const est = estimateHinglishFoodMacros(name);
    setCalories(String(est.calories));
    setProteinG(String(est.proteinG));
    setCarbsG(String(est.carbsG));
    setFatG(String(est.fatG));
    setMealType(est.mealType);
    setIsJunk(est.isJunk);
  };

  const handleSave = async () => {
    const cleanName = name.trim();
    if (!cleanName || saving) return;
    setSaving(true);
    try {
      await onSubmit(
        {
          name: cleanName,
          calories: Math.max(0, Number(calories) || 0),
          proteinG: Math.max(0, Number(proteinG) || 0),
          carbsG: Math.max(0, Number(carbsG) || 0),
          fatG: Math.max(0, Number(fatG) || 0),
          mealType,
          isJunk,
          source: 'manual',
        },
        !editingMeal && savePreset
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = [
    styles.input,
    {
      backgroundColor: tokens.background,
      borderColor: tokens.border,
      color: tokens.foreground,
    },
  ];

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Log Custom Meal"
      subtitle="Type Indian or regular food & auto-estimate macros"
      footer={
        <View style={styles.footerRow}>
          <Button label="Cancel" variant="secondary" onPress={onClose} style={styles.flexBtn} />
          <Button
            label="Save Meal"
            variant="primary"
            onPress={() => void handleSave()}
            loading={saving}
            disabled={!name.trim()}
            style={styles.flexBtn}
          />
        </View>
      }
    >
      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Meal Name</Text>
        <View style={styles.nameRow}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. 4 boiled eggs, paneer bhurji, momos"
            placeholderTextColor={tokens.mutedForeground}
            style={[inputStyle, styles.flexInput]}
          />
          <Button
            label="Estimate"
            size="sm"
            variant="secondary"
            leftIcon={<Sparkles size={14} color={tokens.primary} />}
            onPress={handleEstimate}
            disabled={!name.trim()}
          />
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Meal Slot</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {MEAL_TYPES.map((t) => (
            <Chip
              key={t.id}
              label={t.label}
              selected={mealType === t.id}
              onPress={() => setMealType(t.id)}
            />
          ))}
        </ScrollView>
      </View>

      <View style={styles.macroGrid}>
        <View style={styles.macroCol}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Calories (kcal)</Text>
          <TextInput
            value={calories}
            onChangeText={setCalories}
            keyboardType="numeric"
            placeholder="350"
            placeholderTextColor={tokens.mutedForeground}
            style={inputStyle}
          />
        </View>
        <View style={styles.macroCol}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Protein (g)</Text>
          <TextInput
            value={proteinG}
            onChangeText={setProteinG}
            keyboardType="decimal-pad"
            placeholder="24"
            placeholderTextColor={tokens.mutedForeground}
            style={inputStyle}
          />
        </View>
      </View>

      <View style={styles.macroGrid}>
        <View style={styles.macroCol}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Carbs (g)</Text>
          <TextInput
            value={carbsG}
            onChangeText={setCarbsG}
            keyboardType="decimal-pad"
            placeholder="40"
            placeholderTextColor={tokens.mutedForeground}
            style={inputStyle}
          />
        </View>
        <View style={styles.macroCol}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Fat (g)</Text>
          <TextInput
            value={fatG}
            onChangeText={setFatG}
            keyboardType="decimal-pad"
            placeholder="10"
            placeholderTextColor={tokens.mutedForeground}
            style={inputStyle}
          />
        </View>
      </View>

      <View style={styles.junkRow}>
        <Chip
          label={isJunk ? 'Marked as Junk / Cheat' : 'Mark as Junk / Cheat'}
          selected={isJunk}
          color={tokens.destructive}
          onPress={() => setIsJunk((prev) => !prev)}
        />
        {!editingMeal ? (
          <Chip
            label={savePreset ? 'Save as Preset ✓' : 'Save as Preset'}
            selected={savePreset}
            onPress={() => setSavePreset((prev) => !prev)}
          />
        ) : null}
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  field: { gap: SPACING.xs + 2 },
  label: { fontSize: 12, fontWeight: '600' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  flexInput: { flex: 1 },
  input: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 14,
  },
  chipRow: { flexDirection: 'row', gap: SPACING.sm },
  macroGrid: { flexDirection: 'row', gap: SPACING.md },
  macroCol: { flex: 1, gap: SPACING.xs + 2 },
  junkRow: { flexDirection: 'row', paddingTop: SPACING.xs },
  footerRow: { flexDirection: 'row', gap: SPACING.md },
  flexBtn: { flex: 1 },
});
