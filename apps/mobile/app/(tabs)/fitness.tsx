import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Droplets, Dumbbell, Flame, Footprints, Plus } from 'lucide-react-native';
import { useFitnessFuelController, useFitnessStore } from '@habitflow/controllers';
import { useAppTheme } from '../../theme/ThemeProvider';

export default function FitnessTabScreen(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const ctrl = useFitnessFuelController();
  const workouts = useFitnessStore((s) => s.workoutSessions);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: tokens.foreground }]}>Fitness & Fuel</Text>
        <Text style={[styles.subtitle, { color: tokens.mutedForeground }]}>
          Live store-connected daily macros, hydration & workouts
        </Text>

        <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <View style={styles.rowHeader}>
            <Flame size={18} color={tokens.warning} />
            <Text style={[styles.cardTitle, { color: tokens.foreground }]}>Daily Nutrition</Text>
          </View>
          <Text style={[styles.bigVal, { color: tokens.foreground }]}>
            {ctrl.fuelSummary.caloriesConsumed} / {ctrl.fuelSummary.calorieTarget} kcal
          </Text>
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            Protein {Math.round(ctrl.fuelSummary.proteinConsumedG)}g / {ctrl.fuelSummary.proteinTargetG}g ·
            Carbs {Math.round(ctrl.fuelSummary.carbsConsumedG)}g · Fat {Math.round(ctrl.fuelSummary.fatConsumedG)}g
          </Text>
        </View>

        <View style={styles.splitRow}>
          <View style={[styles.halfCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
            <Droplets size={18} color={tokens.info} />
            <Text style={[styles.metric, { color: tokens.foreground }]}>{ctrl.fuelSummary.waterMl} ml</Text>
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
              Goal {ctrl.fuelSummary.waterTargetMl} ml
            </Text>
            <Pressable
              onPress={() => void ctrl.handleQuickWater(250)}
              style={[styles.chipBtn, { backgroundColor: tokens.primary }]}
            >
              <Plus size={14} color={tokens.primaryForeground} />
              <Text style={[styles.chipText, { color: tokens.primaryForeground }]}>250 ml</Text>
            </Pressable>
          </View>

          <View style={[styles.halfCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
            <Footprints size={18} color={tokens.success} />
            <Text style={[styles.metric, { color: tokens.foreground }]}>
              {ctrl.fuelSummary.steps.toLocaleString()}
            </Text>
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
              Goal {ctrl.fuelSummary.stepsTarget.toLocaleString()}
            </Text>
            <Pressable
              onPress={() => void ctrl.handleQuickSteps(1000)}
              style={[styles.chipBtn, { backgroundColor: tokens.primary }]}
            >
              <Plus size={14} color={tokens.primaryForeground} />
              <Text style={[styles.chipText, { color: tokens.primaryForeground }]}>1k steps</Text>
            </Pressable>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <View style={styles.rowHeader}>
            <Dumbbell size={18} color={tokens.primary} />
            <Text style={[styles.cardTitle, { color: tokens.foreground }]}>
              Logged Today ({ctrl.dayMeals.length} meals · {workouts.length} total workouts)
            </Text>
          </View>
          {ctrl.dayMeals.length === 0 ? (
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
              No meals logged yet today. Use Quick Capture (+) to log food or workouts.
            </Text>
          ) : (
            ctrl.dayMeals.slice(0, 6).map((meal) => (
              <View key={meal.id} style={[styles.listRow, { borderTopColor: tokens.border }]}>
                <Text style={[styles.listTitle, { color: tokens.foreground }]} numberOfLines={1}>
                  {meal.name}
                </Text>
                <Text style={[styles.listVal, { color: tokens.mutedForeground }]}>
                  {meal.calories} kcal · {Math.round(meal.proteinG)}g P
                </Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: { fontSize: 13 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 8 },
  rowHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: '700' },
  bigVal: { fontSize: 22, fontWeight: '800' },
  metric: { fontSize: 20, fontWeight: '800' },
  meta: { fontSize: 12 },
  splitRow: { flexDirection: 'row', gap: 12 },
  halfCard: { flex: 1, borderRadius: 16, borderWidth: 1, padding: 14, gap: 6 },
  chipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 7,
    borderRadius: 10,
    marginTop: 4,
  },
  chipText: { fontSize: 12, fontWeight: '700' },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    gap: 8,
  },
  listTitle: { fontSize: 13, fontWeight: '600', flex: 1 },
  listVal: { fontSize: 12 },
});
