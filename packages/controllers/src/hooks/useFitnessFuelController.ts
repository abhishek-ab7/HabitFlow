import { useCallback, useMemo } from 'react';
import {
  getIstIsoDate,
  type MealLogFormData,
  type MealTemplate,
} from '@habitflow/core';
import { usePlatform } from '../platform-context';
import { useFitnessStore } from '../stores/fitness-store';

export function useFitnessFuelController(date = getIstIsoDate()) {
  const { notifier, sensory } = usePlatform();
  const cleanDate = date.slice(0, 10);

  const profile = useFitnessStore((s) => s.profile);
  const dailyLogs = useFitnessStore((s) => s.dailyLogs);
  const mealTemplates = useFitnessStore((s) => s.mealTemplates);
  const mealLogs = useFitnessStore((s) => s.mealLogs);
  const isLoading = useFitnessStore((s) => s.isLoading);

  const addWater = useFitnessStore((s) => s.addWater);
  const addSteps = useFitnessStore((s) => s.addSteps);
  const upsertDailyLog = useFitnessStore((s) => s.upsertDailyLog);
  const toggleLowEnergyMode = useFitnessStore((s) => s.toggleLowEnergyMode);
  const logMeal = useFitnessStore((s) => s.logMeal);
  const deleteMealLog = useFitnessStore((s) => s.deleteMealLog);
  const getDailyFuelSummary = useFitnessStore((s) => s.getDailyFuelSummary);

  const fuelSummary = useMemo(
    () => getDailyFuelSummary(cleanDate),
    [cleanDate, mealLogs, dailyLogs, profile, getDailyFuelSummary]
  );

  const dayMeals = useMemo(
    () => mealLogs.filter((m) => m.date.slice(0, 10) === cleanDate),
    [mealLogs, cleanDate]
  );

  const pinnedTemplates = useMemo(
    () => mealTemplates.filter((t) => t.isPinned),
    [mealTemplates]
  );

  const handleQuickWater = useCallback(
    async (deltaMl: number) => {
      sensory.trigger('tap');
      const updated = await addWater(deltaMl, cleanDate);
      notifier.success(`Water: ${updated.waterMl} ml`);
      return updated;
    },
    [addWater, cleanDate, sensory, notifier]
  );

  const handleQuickSteps = useCallback(
    async (deltaSteps: number) => {
      sensory.trigger('tap');
      const updated = await addSteps(deltaSteps, cleanDate);
      notifier.success(`Steps: ${updated.steps.toLocaleString()}`);
      return updated;
    },
    [addSteps, cleanDate, sensory, notifier]
  );

  const handleToggleLowEnergy = useCallback(async () => {
    sensory.trigger('toggle');
    const updated = await toggleLowEnergyMode(cleanDate);
    notifier.info(updated.lowEnergyMode ? 'Low-energy mode enabled' : 'Standard targets restored');
    return updated;
  }, [toggleLowEnergyMode, cleanDate, sensory, notifier]);

  const handleLogTemplate = useCallback(
    async (template: MealTemplate, multiplier = 1) => {
      sensory.trigger('complete');
      const meal = await logMeal({
        date: cleanDate,
        name: template.name,
        calories: Math.round(template.calories * multiplier),
        proteinG: Math.round(template.proteinG * multiplier * 10) / 10,
        carbsG: Math.round(template.carbsG * multiplier * 10) / 10,
        fatG: Math.round(template.fatG * multiplier * 10) / 10,
        fiberG: template.fiberG ? Math.round(template.fiberG * multiplier * 10) / 10 : null,
        quantityMultiplier: multiplier,
        mealType: template.mealType ?? 'lunch',
        isJunk: template.isJunk,
        templateId: template.id,
        source: 'staple',
      });
      notifier.success(`Logged ${meal.name} (${meal.calories} kcal)`);
      return meal;
    },
    [logMeal, cleanDate, sensory, notifier]
  );

  const handleLogCustomMeal = useCallback(
    async (data: MealLogFormData) => {
      sensory.trigger('complete');
      const meal = await logMeal({ ...data, date: data.date ?? cleanDate });
      notifier.success(`Logged ${meal.name}`);
      return meal;
    },
    [logMeal, cleanDate, sensory, notifier]
  );

  const handleDeleteMeal = useCallback(
    async (id: string) => {
      sensory.trigger('uncheck');
      await deleteMealLog(id);
      notifier.info('Meal removed');
    },
    [deleteMealLog, sensory, notifier]
  );

  return {
    date: cleanDate,
    isLoading,
    profile,
    fuelSummary,
    dayMeals,
    mealTemplates,
    pinnedTemplates,
    handleQuickWater,
    handleQuickSteps,
    handleToggleLowEnergy,
    handleLogTemplate,
    handleLogCustomMeal,
    handleDeleteMeal,
    upsertDailyLog,
  };
}
