import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Pencil, Plus, Trash2 } from 'lucide-react-native';
import type { FinanceCategory } from '@habitflow/core';
import { useFinanceStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ModalSheet } from '../ui';

const CATEGORY_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#ef4444'];

export interface CategoryManagerSheetProps {
  visible: boolean;
  onClose: () => void;
}

export function CategoryManagerSheet({
  visible,
  onClose,
}: CategoryManagerSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const categories = useFinanceStore((s) => s.categories);
  const createCategory = useFinanceStore((s) => s.createCategory);
  const updateCategory = useFinanceStore((s) => s.updateCategory);
  const deleteCategory = useFinanceStore((s) => s.deleteCategory);

  const [editing, setEditing] = useState<FinanceCategory | null>(null);
  const [name, setName] = useState('');
  const [catType, setCatType] = useState<'expense' | 'income' | 'both'>('expense');
  const [cap, setCap] = useState('');
  const [color, setColor] = useState(CATEGORY_COLORS[0]);
  const [saving, setSaving] = useState(false);

  const activeCategories = useMemo(
    () => categories.filter((c) => !c.archived && !c.deletedAt).sort((a, b) => a.order - b.order),
    [categories]
  );

  const resetForm = () => {
    setEditing(null);
    setName('');
    setCatType('expense');
    setCap('');
    setColor(CATEGORY_COLORS[0]);
  };

  const startEdit = (cat: FinanceCategory) => {
    setEditing(cat);
    setName(cat.name);
    setCatType(cat.type);
    setCap(cat.monthlyBudgetLimit > 0 ? String(cat.monthlyBudgetLimit) : '');
    setColor(cat.color || CATEGORY_COLORS[0]);
  };

  const handleSave = async () => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const limit = Math.max(0, Number.parseFloat(cap) || 0);

    setSaving(true);
    try {
      if (editing) {
        await updateCategory(editing.id, {
          name: cleanName,
          type: catType,
          monthlyBudgetLimit: limit,
          color,
        });
      } else {
        const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom';
        await createCategory({
          name: cleanName,
          slug,
          type: catType,
          icon: 'Tag',
          color,
          monthlyBudgetLimit: limit,
          subcategories: [],
          order: activeCategories.length,
          isSystem: false,
          archived: false,
        });
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (cat: FinanceCategory) => {
    Alert.alert('Delete Category', `Delete "${cat.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void deleteCategory(cat.id);
          if (editing?.id === cat.id) resetForm();
        },
      },
    ]);
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={() => {
        resetForm();
        onClose();
      }}
      title="Categories & Caps"
      subtitle="Add, edit, or delete expense & income categories"
    >
      <View style={[styles.formCard, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>
          {editing ? `Editing: ${editing.name}` : 'New Category'}
        </Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="e.g. Dining Out, Freelance"
          placeholderTextColor={tokens.mutedForeground}
          style={[styles.input, { borderColor: tokens.border, color: tokens.foreground, backgroundColor: tokens.card }]}
        />
        <View style={styles.rowGap}>
          {(['expense', 'income', 'both'] as const).map((t) => (
            <Chip key={t} label={t} selected={catType === t} onPress={() => setCatType(t)} />
          ))}
        </View>
        <TextInput
          value={cap}
          onChangeText={setCap}
          keyboardType="decimal-pad"
          placeholder="Monthly cap ₹ (optional)"
          placeholderTextColor={tokens.mutedForeground}
          style={[styles.input, { borderColor: tokens.border, color: tokens.foreground, backgroundColor: tokens.card }]}
        />
        <View style={styles.rowGap}>
          {CATEGORY_COLORS.map((c) => (
            <Pressable
              key={c}
              onPress={() => setColor(c)}
              style={[
                styles.dot,
                { backgroundColor: c, borderWidth: color === c ? 2.5 : 0, borderColor: tokens.foreground },
              ]}
            />
          ))}
        </View>
        <View style={styles.rowGap}>
          <Button
            label={saving ? 'Saving...' : editing ? 'Update Category' : 'Add Category'}
            leftIcon={<Plus size={14} color={tokens.primaryForeground} />}
            onPress={() => void handleSave()}
            disabled={!name.trim() || saving}
            style={styles.flex1}
          />
          {editing ? (
            <Button label="Cancel" variant="secondary" onPress={resetForm} />
          ) : null}
        </View>
      </View>

      <View style={styles.list}>
        {activeCategories.map((cat) => (
          <View
            key={cat.id}
            style={[styles.catRow, { borderColor: tokens.border, backgroundColor: tokens.background }]}
          >
            <View style={[styles.badgeDot, { backgroundColor: cat.color || tokens.primary }]} />
            <View style={styles.catInfo}>
              <Text style={[styles.catName, { color: tokens.foreground }]}>{cat.name}</Text>
              <Text style={[styles.catMeta, { color: tokens.mutedForeground }]}>
                {cat.type}
                {cat.monthlyBudgetLimit > 0 ? ` · Cap ₹${cat.monthlyBudgetLimit.toLocaleString('en-IN')}` : ''}
              </Text>
            </View>
            <Pressable onPress={() => startEdit(cat)} hitSlop={8} style={styles.iconBtn}>
              <Pencil size={15} color={tokens.primary} />
            </Pressable>
            <Pressable onPress={() => handleDelete(cat)} hitSlop={8} style={styles.iconBtn}>
              <Trash2 size={15} color={tokens.destructive} />
            </Pressable>
          </View>
        ))}
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  formCard: { borderWidth: 1, borderRadius: RADII.lg, padding: 12, gap: 10 },
  label: { fontSize: 12, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    fontWeight: '600',
  },
  rowGap: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  dot: { width: 22, height: 22, borderRadius: 11 },
  flex1: { flex: 1 },
  list: { gap: 8, marginTop: 4 },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 10,
  },
  badgeDot: { width: 10, height: 10, borderRadius: 5 },
  catInfo: { flex: 1 },
  catName: { fontSize: 14, fontWeight: '700' },
  catMeta: { fontSize: 11 },
  iconBtn: { padding: 4 },
});
