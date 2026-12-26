import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check, ChevronLeft, Plus } from 'lucide-react-native';
import { useFinanceStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, ModalSheet } from '../ui';
import { CategoryIcon } from './CategoryIcon';

const CUSTOM_ICONS = [
  'Utensils',
  'ShoppingBasket',
  'Plane',
  'Bed',
  'Receipt',
  'Tv',
  'ShoppingBag',
  'Gift',
  'Coffee',
  'Fuel',
  'PieChart',
  'HeartPulse',
  'Film',
  'Home',
  'BookOpen',
  'Dumbbell',
  'MoreHorizontal',
] as const;

const CUSTOM_COLORS = [
  '#f59e0b',
  '#f43f5e',
  '#3b82f6',
  '#a855f7',
  '#10b981',
  '#06b6d4',
  '#ec4899',
  '#64748b',
] as const;

export interface CategoryPickerSheetProps {
  visible: boolean;
  onClose: () => void;
  selectedCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
}

export function CategoryPickerSheet({
  visible,
  onClose,
  selectedCategoryId,
  onSelectCategory,
}: CategoryPickerSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const categories = useFinanceStore((s) => s.categories);
  const createCategory = useFinanceStore((s) => s.createCategory);

  const [isCreatingCustom, setIsCreatingCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customIcon, setCustomIcon] = useState<string>('Tag');
  const [customColor, setCustomColor] = useState<string>('#6366f1');
  const [isSaving, setIsSaving] = useState(false);

  const activeCategories = useMemo(
    () =>
      categories
        .filter((c) => !c.deletedAt && !c.archived)
        .sort((a, b) => a.order - b.order),
    [categories]
  );

  const resetAndClose = () => {
    setIsCreatingCustom(false);
    setCustomName('');
    onClose();
  };

  const handleSelect = (id: string) => {
    void Haptics.selectionAsync().catch(() => undefined);
    onSelectCategory(id);
    resetAndClose();
  };

  const handleCreateCustom = async () => {
    const trimmed = customName.trim();
    if (!trimmed) {
      Alert.alert('Category Name', 'Enter a category name to continue.');
      return;
    }

    setIsSaving(true);
    try {
      const slug =
        trimmed
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '') || `custom-${Date.now()}`;
      const created = await createCategory({
        name: trimmed,
        slug: `${slug}-${Date.now().toString(36)}`,
        type: 'expense',
        icon: customIcon,
        color: customColor,
        monthlyBudgetLimit: 0,
        subcategories: [],
        order: categories.length,
        isSystem: false,
        archived: false,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onSelectCategory(created.id);
      resetAndClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={resetAndClose}
      maxHeightPercent="82%"
      header={
        <View style={styles.headerRow}>
          {isCreatingCustom ? (
            <Pressable
              onPress={() => setIsCreatingCustom(false)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Back to categories"
              style={styles.backBtn}
            >
              <ChevronLeft size={20} color={tokens.foreground} />
            </Pressable>
          ) : null}
          <Text style={[styles.headerTitle, { color: tokens.foreground }]}>
            {isCreatingCustom ? 'Add Custom Category' : 'Select Category'}
          </Text>
        </View>
      }
    >
      {!isCreatingCustom ? (
        <View style={styles.grid}>
          {activeCategories.map((cat) => {
            const isSelected = selectedCategoryId === cat.id;
            const catColor = cat.color || '#64748b';
            return (
              <Pressable
                key={cat.id}
                onPress={() => handleSelect(cat.id)}
                accessibilityRole="button"
                accessibilityLabel={cat.name}
                accessibilityState={{ selected: isSelected }}
                style={styles.gridCell}
              >
                <View
                  style={[
                    styles.iconCircle,
                    {
                      borderColor: isSelected ? tokens.primary : `${catColor}85`,
                      borderWidth: isSelected ? 2.5 : 1.75,
                      backgroundColor: isSelected ? `${catColor}26` : `${catColor}14`,
                    },
                  ]}
                >
                  <CategoryIcon name={cat.icon} size={22} color={catColor} />
                </View>
                <Text
                  style={[
                    styles.cellLabel,
                    {
                      color: isSelected ? tokens.primary : tokens.foreground,
                      fontWeight: isSelected ? '700' : '500',
                    },
                  ]}
                  numberOfLines={2}
                >
                  {cat.name}
                </Text>
              </Pressable>
            );
          })}

          <Pressable
            onPress={() => setIsCreatingCustom(true)}
            accessibilityRole="button"
            accessibilityLabel="Add custom category"
            style={styles.gridCell}
          >
            <View
              style={[
                styles.iconCircle,
                {
                  backgroundColor: tokens.primary,
                  borderColor: tokens.primary,
                  borderWidth: 1.75,
                },
              ]}
            >
              <Plus size={22} color={tokens.primaryForeground} />
            </View>
            <Text style={[styles.cellLabel, { color: tokens.foreground, fontWeight: '600' }]} numberOfLines={2}>
              Add Custom
            </Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.customForm}>
          <View style={styles.field}>
            <Text style={[styles.label, { color: tokens.mutedForeground }]}>Category Name</Text>
            <TextInput
              value={customName}
              onChangeText={setCustomName}
              placeholder="e.g. Coffee, Stays, Gifts..."
              placeholderTextColor={tokens.mutedForeground}
              autoFocus
              style={[
                styles.input,
                {
                  backgroundColor: tokens.cardElevated,
                  borderColor: tokens.border,
                  color: tokens.foreground,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: tokens.mutedForeground }]}>Color</Text>
            <View style={styles.colorRow}>
              {CUSTOM_COLORS.map((color) => {
                const active = customColor === color;
                return (
                  <Pressable
                    key={color}
                    onPress={() => setCustomColor(color)}
                    accessibilityRole="button"
                    accessibilityLabel={`Select color ${color}`}
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.colorSwatch,
                      {
                        backgroundColor: color,
                        borderColor: active ? tokens.foreground : 'transparent',
                        borderWidth: active ? 2.5 : 0,
                      },
                    ]}
                  >
                    {active ? <Check size={15} color="#ffffff" /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: tokens.mutedForeground }]}>Icon</Text>
            <View style={styles.iconGrid}>
              {CUSTOM_ICONS.map((iconName) => {
                const active = customIcon === iconName;
                return (
                  <Pressable
                    key={iconName}
                    onPress={() => setCustomIcon(iconName)}
                    accessibilityRole="button"
                    accessibilityLabel={`Select icon ${iconName}`}
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.iconPickCell,
                      {
                        borderColor: active ? tokens.primary : tokens.border,
                        backgroundColor: active ? `${tokens.primary}18` : tokens.cardElevated,
                      },
                    ]}
                  >
                    <CategoryIcon
                      name={iconName}
                      size={20}
                      color={active ? customColor : tokens.mutedForeground}
                    />
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Button
            label={isSaving ? 'Adding...' : 'Create & Select'}
            onPress={() => void handleCreateCustom()}
            loading={isSaving}
            disabled={!customName.trim() || isSaving}
            fullWidth
          />
        </View>
      )}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingVertical: 4,
  },
  backBtn: {
    padding: 4,
    marginLeft: -4,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingVertical: SPACING.xs,
  },
  gridCell: {
    width: '25%',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
    paddingBottom: SPACING.md + 2,
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellLabel: {
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
  },
  customForm: {
    gap: SPACING.md + 2,
    paddingBottom: SPACING.sm,
  },
  field: {
    gap: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    height: 44,
    borderRadius: RADII.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    fontSize: 14,
  },
  colorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  colorSwatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconPickCell: {
    width: '14.5%',
    minWidth: 44,
    height: 42,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
