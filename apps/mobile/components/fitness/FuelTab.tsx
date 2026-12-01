import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  AlertTriangle,
  BatteryLow,
  Droplets,
  Flame,
  Plus,
  Trash2,
  Utensils,
} from 'lucide-react-native';
import { STARTER_INDIAN_STAPLES } from '@habitflow/core';
import { useFitnessFuelController } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, Chip, EmptyState, ProgressBar, SectionHeader } from '../ui';
import { BioCheckInCard } from './BioCheckInCard';
import { CustomMealModal } from './CustomMealModal';

export function FuelTab(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const ctrl = useFitnessFuelController();

  const [mealModalOpen, setMealModalOpen] = useState(false);

  const handleWater = async (ml: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    await ctrl.handleQuickWater(ml);
  };

  const { fuelSummary } = ctrl;
  const isLowEnergy = Boolean(fuelSummary.lowEnergyMode);

  return (
    <View style={styles.container}>
      {/* Macros + Low Energy Mode */}
      <Card style={styles.cardGap}>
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
      <Card style={styles.cardGap}>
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
            leftIcon={<Plus size={14} color={tokens.info} />}
            onPress={() => void handleWater(250)}
            style={styles.flexBtn}
          />
          <Button
            label="+500 ml"
            size="sm"
            variant="primary"
            leftIcon={<Plus size={14} color={tokens.primaryForeground} />}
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

      {/* Pinned Indian Staples + Custom Meal */}
      <Card style={styles.cardGap}>
        <SectionHeader
          title="1-Tap Indian Staples"
          subtitle="Tap to log instantly or add a custom meal"
          action={
            <Button
              label="Custom"
              size="sm"
              variant="primary"
              leftIcon={<Plus size={14} color={tokens.primaryForeground} />}
              onPress={() => setMealModalOpen(true)}
            />
          }
        />
        <View style={styles.chipWrap}>
          {ctrl.pinnedTemplates.length > 0
            ? ctrl.pinnedTemplates.map((tpl) => (
                <Chip
                  key={tpl.id}
                  label={tpl.name}
                  badge={`${tpl.calories}`}
                  onPress={() => void ctrl.handleLogTemplate(tpl, 1)}
                />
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
      <Card style={styles.cardGap}>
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
        onClose={() => setMealModalOpen(false)}
        onSubmit={async (data) => {
          await ctrl.handleLogCustomMeal(data);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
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
