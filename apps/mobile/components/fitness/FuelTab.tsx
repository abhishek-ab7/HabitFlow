import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  AlertTriangle,
  BatteryLow,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Flame,
  Pencil,
  Plus,
  Trash2,
  Utensils,
} from 'lucide-react-native';
import { getIstIsoDate, STARTER_INDIAN_STAPLES, type MealLog } from '@habitflow/core';
import { useFitnessFuelController, useFitnessStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, Chip, EmptyState, ProgressBar, SectionHeader } from '../ui';
import { BioCheckInCard } from './BioCheckInCard';
import { CustomMealModal } from './CustomMealModal';
import { HealthConnectCard } from './HealthConnectCard';

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function FuelTab(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const todayIso = getIstIsoDate();
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const ctrl = useFitnessFuelController(selectedDate);
  const updateMealLog = useFitnessStore((s) => s.updateMealLog);
  const createMealTemplate = useFitnessStore((s) => s.createMealTemplate);
  const deleteMealTemplate = useFitnessStore((s) => s.deleteMealTemplate);

  const [mealModalOpen, setMealModalOpen] = useState(false);
  const [editingMeal, setEditingMeal] = useState<MealLog | null>(null);

  const handleWater = async (ml: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    await ctrl.handleQuickWater(ml);
  };

  const { fuelSummary } = ctrl;
  const isLowEnergy = Boolean(fuelSummary.lowEnergyMode);

  return (
    <View style={styles.container}>
      <View style={[styles.dateBar, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
        <Pressable onPress={() => setSelectedDate((d) => shiftIsoDate(d, -1))} hitSlop={8} style={styles.dateArrow}>
          <ChevronLeft size={18} color={tokens.foreground} />
        </Pressable>
        <Text style={[styles.cardTitle, { color: tokens.foreground }]}>
          {selectedDate === todayIso ? `Today · ${selectedDate}` : selectedDate}
        </Text>
        <Pressable
          onPress={() => setSelectedDate((d) => (d < todayIso ? shiftIsoDate(d, 1) : d))}
          hitSlop={8}
          style={[styles.dateArrow, { opacity: selectedDate < todayIso ? 1 : 0.35 }]}
        >
          <ChevronRight size={18} color={tokens.foreground} />
        </Pressable>
      </View>

      {/* Macros + Low Energy Mode */}
      <Card surface="hero" domain="fitness" style={styles.cardGap}>
        <View style={styles.rowBetween}>
          <View style={styles.rowCenter}>
            <Flame size={18} color={tokens.warning} />
            <Text style={[styles.cardTitle, { color: tokens.foreground }]}>Daily Macros</Text>
          </View>
          <Chip
            label={isLowEnergy ? 'Low-Energy ON' : 'Low-Energy'}
            selected={isLowEnergy}
            color={tokens.warning}
            icon={
              <BatteryLow
                size={14}
                color={isLowEnergy ? tokens.primaryForeground : tokens.warning}
              />
            }
            onPress={() => void ctrl.handleToggleLowEnergy()}
          />
        </View>

        <ProgressBar
          progress={fuelSummary.caloriePct}
          tone={fuelSummary.caloriePct > 105 ? 'destructive' : 'warning'}
          label={`Calories · ${fuelSummary.caloriesConsumed} / ${fuelSummary.calorieTarget} kcal`}
          showPercentage
          height={10}
        />

        <ProgressBar
          progress={fuelSummary.proteinPct}
          tone="success"
          label={`Protein · ${Math.round(fuelSummary.proteinConsumedG)}g / ${fuelSummary.proteinTargetG}g`}
          showPercentage
          height={10}
        />

        <View style={styles.macroFooter}>
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            Carbs {Math.round(fuelSummary.carbsConsumedG)}g · Fat {Math.round(fuelSummary.fatConsumedG)}g
          </Text>
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            {fuelSummary.caloriesRemaining >= 0
              ? `${fuelSummary.caloriesRemaining} kcal left`
              : `${Math.abs(fuelSummary.caloriesRemaining)} kcal over`}
          </Text>
        </View>
      </Card>

      {/* Hydration Quick-Add */}
      <Card surface="card" domain="fitness" style={styles.cardGap}>
        <View style={styles.rowBetween}>
          <View style={styles.rowCenter}>
            <Droplets size={18} color={tokens.info} />
            <Text style={[styles.cardTitle, { color: tokens.foreground }]}>Hydration</Text>
          </View>
          <Text style={[styles.metricSmall, { color: tokens.foreground }]}>
            {fuelSummary.waterMl} / {fuelSummary.waterTargetMl} ml
          </Text>
        </View>
        <ProgressBar progress={fuelSummary.waterPct} tone="info" height={8} />
        <View style={styles.btnRow}>
          <Button
            label="+250 ml"
            size="sm"
            variant="secondary"
            onPress={() => void handleWater(250)}
            style={styles.flexBtn}
          />
          <Button
            label="+500 ml"
            size="sm"
            variant="primary"
            onPress={() => void handleWater(500)}
            style={styles.flexBtn}
          />
        </View>
      </Card>

      {/* Bio Check-in: Sleep, Weight, Steps */}
      <BioCheckInCard
        date={ctrl.date}
        sleepTargetHours={fuelSummary.sleepTargetHours}
        steps={fuelSummary.steps}
        stepsTarget={fuelSummary.stepsTarget}
        upsertDailyLog={ctrl.upsertDailyLog}
        onQuickSteps={ctrl.handleQuickSteps}
      />

      {/* Android Health Connect (Google Health / Fitbit / Samsung Health sync) */}
      <HealthConnectCard date={ctrl.date} />

      {/* Pinned Indian Staples + Custom Meal */}
      <Card surface="card" domain="fitness" style={styles.cardGap}>
        <SectionHeader
          title="1-Tap Indian Staples"
          subtitle="Tap to log instantly or add a custom meal"
          action={
            <Button
              label="Custom"
              size="sm"
              variant="primary"
              leftIcon={<Plus size={14} color={tokens.primaryForeground} />}
              onPress={() => {
                setEditingMeal(null);
                setMealModalOpen(true);
              }}
            />
          }
        />
        <View style={styles.chipWrap}>
          {ctrl.pinnedTemplates.length > 0
            ? ctrl.pinnedTemplates.map((tpl) => (
                <View key={tpl.id} style={styles.rowCenter}>
                  <Chip
                    label={tpl.name}
                    badge={`${tpl.calories}`}
                    onPress={() => void ctrl.handleLogTemplate(tpl, 1)}
                  />
                  <Pressable onPress={() => void deleteMealTemplate(tpl.id)} hitSlop={6}>
                    <Trash2 size={12} color={tokens.mutedForeground} />
                  </Pressable>
                </View>
              ))
            : STARTER_INDIAN_STAPLES.map((st) => (
                <Chip
                  key={st.name}
                  label={st.name}
                  badge={`${st.calories}`}
                  onPress={() =>
                    void ctrl.handleLogCustomMeal({
                      name: st.name,
                      calories: st.calories,
                      proteinG: st.proteinG,
                      carbsG: st.carbsG,
                      fatG: st.fatG,
                      mealType: st.mealType ?? 'lunch',
                      isJunk: st.isJunk,
                      source: 'staple',
                    })
                  }
                />
              ))}
        </View>
      </Card>

      {/* Today's Logged Meals */}
      <Card surface="card" domain="fitness" style={styles.cardGap}>
        <SectionHeader
          title={`Today's Meals (${ctrl.dayMeals.length})`}
          subtitle={
            fuelSummary.junkMealCount > 0
              ? `${fuelSummary.junkMealCount} junk meal(s) · ${fuelSummary.junkCalories} kcal`
              : 'Clean fuel day so far'
          }
        />
        {ctrl.dayMeals.length === 0 ? (
          <EmptyState
            icon={<Utensils size={24} color={tokens.primary} />}
            title="No meals logged yet"
            subtitle="Tap an Indian staple above or log a custom meal to track calories and protein."
          />
        ) : (
          ctrl.dayMeals.map((meal) => (
            <View key={meal.id} style={[styles.mealRow, { borderTopColor: tokens.border }]}>
              <View style={styles.mealInfo}>
                <View style={styles.rowCenter}>
                  <Text style={[styles.mealName, { color: tokens.foreground }]} numberOfLines={1}>
                    {meal.name}
                  </Text>
                  {meal.isJunk ? (
                    <View
                      style={[
                        styles.junkPill,
                        { backgroundColor: `${tokens.destructive}22` },
                      ]}
                    >
                      <AlertTriangle size={11} color={tokens.destructive} />
                      <Text style={[styles.junkText, { color: tokens.destructive }]}>Junk</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                  {meal.mealType.replace('_', ' ')} · {meal.calories} kcal · {Math.round(meal.proteinG)}g P
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  setEditingMeal(meal);
                  setMealModalOpen(true);
                }}
                hitSlop={8}
                accessibilityLabel={`Edit ${meal.name}`}
              >
                <Pencil size={15} color={tokens.primary} />
              </Pressable>
              <Pressable
                onPress={() => void ctrl.handleDeleteMeal(meal.id)}
                hitSlop={8}
                accessibilityLabel={`Delete ${meal.name}`}
              >
                <Trash2 size={16} color={tokens.mutedForeground} />
              </Pressable>
            </View>
          ))
        )}
      </Card>

      <CustomMealModal
        visible={mealModalOpen}
        editingMeal={editingMeal}
        onClose={() => {
          setEditingMeal(null);
          setMealModalOpen(false);
        }}
        onSubmit={async (data, savePreset) => {
          const normalized = { ...data, carbsG: data.carbsG ?? 0, fatG: data.fatG ?? 0, isJunk: Boolean(data.isJunk) };
          if (editingMeal) {
            await updateMealLog(editingMeal.id, normalized);
          } else {
            await ctrl.handleLogCustomMeal(data);
            if (savePreset) {
              await createMealTemplate({
                ...normalized,
                hindiAliases: [],
                servingLabel: '1 serving',
                isPinned: true,
                order: ctrl.pinnedTemplates.length,
              });
            }
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  dateBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: RADII.lg, paddingHorizontal: 10, paddingVertical: 8 },
  dateArrow: { padding: 4 },
  cardGap: { gap: SPACING.sm + 2 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  metricSmall: { fontSize: 13, fontWeight: '700' },
  macroFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  meta: { fontSize: 12 },
  btnRow: { flexDirection: 'row', gap: SPACING.sm },
  flexBtn: { flex: 1 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs + 2 },
  mealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    gap: SPACING.sm,
  },
  mealInfo: { flex: 1, gap: 2 },
  mealName: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  junkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADII.full,
  },
  junkText: { fontSize: 10, fontWeight: '700' },
});
