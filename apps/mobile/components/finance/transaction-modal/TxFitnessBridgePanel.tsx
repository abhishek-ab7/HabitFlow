import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Pill, Utensils } from 'lucide-react-native';
import type { FinanceBridgeKind, SupplementInventory } from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../../theme/ThemeProvider';

export interface TxFitnessBridgePanelProps {
  bridgeKind: FinanceBridgeKind;
  dietPreview: { calories: number; proteinG: number };
  alsoLogToDiet: boolean;
  onToggleAlsoLogToDiet: () => void;
  dietCaloriesOverride: string;
  onChangeDietCalories: (v: string) => void;
  dietProteinOverride: string;
  onChangeDietProtein: (v: string) => void;
  restockSupplementEnabled: boolean;
  onToggleRestockSupplement: () => void;
  selectedSupplementId: string;
  onSelectSupplement: (id: string) => void;
  activeSupplements: SupplementInventory[];
  title: string;
  restockServingsStr: string;
  onChangeRestockServings: (v: string) => void;
}

export function TxFitnessBridgePanel({
  bridgeKind,
  dietPreview,
  alsoLogToDiet,
  onToggleAlsoLogToDiet,
  dietCaloriesOverride,
  onChangeDietCalories,
  dietProteinOverride,
  onChangeDietProtein,
  restockSupplementEnabled,
  onToggleRestockSupplement,
  selectedSupplementId,
  onSelectSupplement,
  activeSupplements,
  title,
  restockServingsStr,
  onChangeRestockServings,
}: TxFitnessBridgePanelProps): React.JSX.Element | null {
  const { tokens } = useAppTheme();
  if (bridgeKind === 'none') return null;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: tokens.muted,
          borderColor: tokens.border,
        },
      ]}
    >
      {bridgeKind === 'junk' ? (
        <View style={styles.inlineRow}>
          <Utensils size={14} color={tokens.warning} />
          <Text style={[styles.junkText, { color: tokens.warning }]}>
            Auto-logs ~{dietPreview.calories} kcal ({dietPreview.proteinG}g P) to Diet as Junk Food
          </Text>
        </View>
      ) : null}

      {bridgeKind === 'food_dining' ? (
        <View style={styles.block}>
          <Pressable
            onPress={onToggleAlsoLogToDiet}
            accessibilityRole="button"
            accessibilityState={{ selected: alsoLogToDiet }}
            style={[
              styles.chipBtn,
              {
                backgroundColor: alsoLogToDiet ? `${tokens.success}20` : tokens.cardElevated,
                borderColor: alsoLogToDiet ? tokens.success : tokens.border,
              },
            ]}
          >
            <Utensils size={14} color={alsoLogToDiet ? tokens.success : tokens.foreground} />
            <Text
              style={[
                styles.chipText,
                { color: alsoLogToDiet ? tokens.success : tokens.foreground },
              ]}
            >
              {alsoLogToDiet
                ? `Logging ~${dietCaloriesOverride || dietPreview.calories} kcal to Diet`
                : `Also log ~${dietPreview.calories} kcal to Diet`}
            </Text>
          </Pressable>

          {alsoLogToDiet ? (
            <View style={styles.twoCol}>
              <View style={styles.flex}>
                <Text style={[styles.fieldLabel, { color: tokens.mutedForeground }]}>
                  Calories (kcal)
                </Text>
                <TextInput
                  value={dietCaloriesOverride}
                  onChangeText={onChangeDietCalories}
                  keyboardType="numeric"
                  placeholder={String(dietPreview.calories)}
                  placeholderTextColor={tokens.mutedForeground}
                  style={[
                    styles.smallInput,
                    {
                      backgroundColor: tokens.cardElevated,
                      borderColor: tokens.border,
                      color: tokens.foreground,
                    },
                  ]}
                />
              </View>
              <View style={styles.flex}>
                <Text style={[styles.fieldLabel, { color: tokens.mutedForeground }]}>
                  Protein (g)
                </Text>
                <TextInput
                  value={dietProteinOverride}
                  onChangeText={onChangeDietProtein}
                  keyboardType="numeric"
                  placeholder={String(dietPreview.proteinG)}
                  placeholderTextColor={tokens.mutedForeground}
                  style={[
                    styles.smallInput,
                    {
                      backgroundColor: tokens.cardElevated,
                      borderColor: tokens.border,
                      color: tokens.foreground,
                    },
                  ]}
                />
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      {bridgeKind === 'health_supplements' ? (
        <View style={styles.block}>
          <Pressable
            onPress={onToggleRestockSupplement}
            accessibilityRole="button"
            accessibilityState={{ selected: restockSupplementEnabled }}
            style={[
              styles.chipBtn,
              {
                backgroundColor: restockSupplementEnabled
                  ? `${tokens.success}20`
                  : tokens.cardElevated,
                borderColor: restockSupplementEnabled ? tokens.success : tokens.border,
              },
            ]}
          >
            <Pill
              size={14}
              color={restockSupplementEnabled ? tokens.success : tokens.foreground}
            />
            <Text
              style={[
                styles.chipText,
                { color: restockSupplementEnabled ? tokens.success : tokens.foreground },
              ]}
            >
              {restockSupplementEnabled ? 'Restocking Supplement on Save' : 'Restock Supplement'}
            </Text>
          </Pressable>

          {restockSupplementEnabled ? (
            <View style={styles.suppForm}>
              <View style={styles.suppPickerCol}>
                <Text style={[styles.fieldLabel, { color: tokens.mutedForeground }]}>
                  Target Supplement
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.suppChipsRow}
                >
                  {activeSupplements.map((s) => {
                    const active = selectedSupplementId === s.id;
                    return (
                      <Pressable
                        key={s.id}
                        onPress={() => onSelectSupplement(s.id)}
                        style={[
                          styles.suppChip,
                          {
                            backgroundColor: active ? tokens.primary : tokens.cardElevated,
                            borderColor: active ? tokens.primary : tokens.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.suppChipText,
                            { color: active ? tokens.primaryForeground : tokens.foreground },
                          ]}
                        >
                          {s.name} ({s.remainingServings} left)
                        </Text>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    onPress={() => onSelectSupplement('__new__')}
                    style={[
                      styles.suppChip,
                      {
                        backgroundColor:
                          selectedSupplementId === '__new__' ? tokens.primary : tokens.cardElevated,
                        borderColor:
                          selectedSupplementId === '__new__' ? tokens.primary : tokens.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.suppChipText,
                        {
                          color:
                            selectedSupplementId === '__new__'
                              ? tokens.primaryForeground
                              : tokens.foreground,
                        },
                      ]}
                    >
                      + Create new ({title.trim() || 'from title'})
                    </Text>
                  </Pressable>
                </ScrollView>
              </View>

              <View style={styles.servingsRow}>
                <Text style={[styles.fieldLabel, { color: tokens.mutedForeground }]}>
                  Servings to add
                </Text>
                <TextInput
                  value={restockServingsStr}
                  onChangeText={onChangeRestockServings}
                  keyboardType="numeric"
                  placeholder="30"
                  placeholderTextColor={tokens.mutedForeground}
                  accessibilityLabel="Restock Servings"
                  style={[
                    styles.smallInput,
                    styles.servingsInput,
                    {
                      backgroundColor: tokens.cardElevated,
                      borderColor: tokens.border,
                      color: tokens.foreground,
                    },
                  ]}
                />
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: SPACING.sm + 2,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  junkText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  block: {
    gap: SPACING.sm,
  },
  chipBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADII.full,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  twoCol: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 4,
  },
  smallInput: {
    height: 36,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  suppForm: {
    gap: SPACING.sm,
  },
  suppPickerCol: {
    gap: 2,
  },
  suppChipsRow: {
    gap: 6,
    paddingVertical: 2,
  },
  suppChip: {
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  suppChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  servingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  servingsInput: {
    width: 84,
    textAlign: 'right',
  },
});
