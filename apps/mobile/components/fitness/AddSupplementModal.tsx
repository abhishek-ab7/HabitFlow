import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type {
  SupplementCategory,
  SupplementInventory,
  SupplementInventoryFormData,
} from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ModalSheet } from '../ui';

export interface AddSupplementModalProps {
  visible: boolean;
  onClose: () => void;
  editingSupplement?: SupplementInventory | null;
  onSubmit: (data: SupplementInventoryFormData) => Promise<void> | void;
}

const CATEGORIES: { id: SupplementCategory; label: string }[] = [
  { id: 'protein', label: 'Protein' },
  { id: 'creatine', label: 'Creatine' },
  { id: 'vitamin', label: 'Vitamin' },
  { id: 'omega', label: 'Omega-3' },
  { id: 'mineral', label: 'Mineral' },
  { id: 'pre_workout', label: 'Pre-WO' },
  { id: 'other', label: 'Other' },
];

export function AddSupplementModal({
  visible,
  onClose,
  editingSupplement,
  onSubmit,
}: AddSupplementModalProps): React.JSX.Element {
  const { tokens } = useAppTheme();

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<SupplementCategory>('protein');
  const [unitLabel, setUnitLabel] = useState('scoop');
  const [totalServings, setTotalServings] = useState('30');
  const [dailyDosage, setDailyDosage] = useState('1');
  const [costInr, setCostInr] = useState('');
  const [proteinG, setProteinG] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingSupplement) {
      setName(editingSupplement.name);
      setBrand(editingSupplement.brand ?? '');
      setCategory(editingSupplement.category);
      setUnitLabel(editingSupplement.unitLabel);
      setTotalServings(String(editingSupplement.totalServings));
      setDailyDosage(String(editingSupplement.dailyDosage));
      setCostInr(String(editingSupplement.costInr));
      setProteinG(
        editingSupplement.proteinPerServingG ? String(editingSupplement.proteinPerServingG) : ''
      );
    } else {
      setName('');
      setBrand('');
      setCategory('protein');
      setUnitLabel('scoop');
      setTotalServings('30');
      setDailyDosage('1');
      setCostInr('');
      setProteinG('');
    }
    setSaving(false);
  }, [visible, editingSupplement]);

  const handleSave = async () => {
    const cleanName = name.trim();
    if (!cleanName || saving) return;
    setSaving(true);
    try {
      const servings = Math.max(1, parseInt(totalServings, 10) || 30);
      const dosage = Math.max(0.25, parseFloat(dailyDosage) || 1);
      const cost = Math.max(0, parseFloat(costInr) || 0);
      const parsedPro = parseFloat(proteinG);

      await onSubmit({
        name: cleanName,
        brand: brand.trim() || null,
        category,
        unitLabel: unitLabel.trim() || 'scoop',
        totalServings: servings,
        remainingServings: editingSupplement?.remainingServings ?? servings,
        dailyDosage: dosage,
        costInr: cost,
        proteinPerServingG: Number.isFinite(parsedPro) && parsedPro > 0 ? parsedPro : null,
        isActive: true,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = [
    styles.input,
    { backgroundColor: tokens.background, borderColor: tokens.border, color: tokens.foreground },
  ];

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Add Supplement"
      subtitle="Track remaining servings & ₹ cost-per-serving ROI"
      footer={
        <View style={styles.footerRow}>
          <Button label="Cancel" variant="secondary" onPress={onClose} style={styles.flexBtn} />
          <Button
            label="Save Supplement"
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
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Supplement Name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="e.g. Whey Isolate, Creatine Monohydrate"
          placeholderTextColor={tokens.mutedForeground}
          style={inputStyle}
        />
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Brand (Optional)</Text>
        <TextInput
          value={brand}
          onChangeText={setBrand}
          placeholder="e.g. MuscleBlaze, Optimum Nutrition"
          placeholderTextColor={tokens.mutedForeground}
          style={inputStyle}
        />
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Category</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {CATEGORIES.map((c) => (
            <Chip
              key={c.id}
              label={c.label}
              selected={category === c.id}
              onPress={() => {
                setCategory(c.id);
                setUnitLabel(c.id === 'protein' || c.id === 'creatine' || c.id === 'pre_workout' ? 'scoop' : 'capsule');
              }}
            />
          ))}
        </ScrollView>
      </View>

      <View style={styles.grid}>
        <View style={styles.col}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Total Servings</Text>
          <TextInput
            value={totalServings}
            onChangeText={setTotalServings}
            keyboardType="numeric"
            placeholder="30"
            placeholderTextColor={tokens.mutedForeground}
            style={inputStyle}
          />
        </View>
        <View style={styles.col}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Daily Dose</Text>
          <TextInput
            value={dailyDosage}
            onChangeText={setDailyDosage}
            keyboardType="decimal-pad"
            placeholder="1"
            placeholderTextColor={tokens.mutedForeground}
            style={inputStyle}
          />
        </View>
      </View>

      <View style={styles.grid}>
        <View style={styles.col}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Pack Cost (₹)</Text>
          <TextInput
            value={costInr}
            onChangeText={setCostInr}
            keyboardType="numeric"
            placeholder="2499"
            placeholderTextColor={tokens.mutedForeground}
            style={inputStyle}
          />
        </View>
        <View style={styles.col}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Unit Label</Text>
          <TextInput
            value={unitLabel}
            onChangeText={setUnitLabel}
            placeholder="scoop / capsule"
            placeholderTextColor={tokens.mutedForeground}
            style={inputStyle}
          />
        </View>
      </View>

      {category === 'protein' ? (
        <View style={styles.field}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Protein per Serving (g)</Text>
          <TextInput
            value={proteinG}
            onChangeText={setProteinG}
            keyboardType="decimal-pad"
            placeholder="24"
            placeholderTextColor={tokens.mutedForeground}
            style={inputStyle}
          />
        </View>
      ) : null}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  field: { gap: SPACING.xs + 2 },
  label: { fontSize: 12, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 14,
  },
  chipRow: { flexDirection: 'row', gap: SPACING.sm },
  grid: { flexDirection: 'row', gap: SPACING.md },
  col: { flex: 1, gap: SPACING.xs + 2 },
  footerRow: { flexDirection: 'row', gap: SPACING.md },
  flexBtn: { flex: 1 },
});
