import type { LiveDomainStoresAdapter } from '@habitflow/controllers';
import { useFinanceStore } from '@/lib/stores/finance-store';
import { useFitnessStore } from '@/lib/stores/fitness';
import { useHabitStore } from '@/lib/stores/habit-store';
import { useTaskStore } from '@/lib/stores/task-store';

/**
 * Bridges Gemini Live tool calls in `apps/web` to the web Dexie-backed Zustand stores.
 */
export const webLiveDomainStores: LiveDomainStoresAdapter = {
  getHabitsSnapshot: () => {
    const s = useHabitStore.getState();
    return {
      habits: s.habits,
      completions: s.completions,
      toggleHabit: async (habitId, date) => {
        await s.toggle(habitId, date);
      },
    };
  },
  getFinanceSnapshot: () => {
    const s = useFinanceStore.getState();
    return {
      accounts: s.accounts,
      categories: s.categories,
      transactions: s.transactions,
      createTransaction: async (data) => {
        const created = await s.addTransaction({
          title: data.title,
          amount: data.amount,
          type: data.type,
          accountId: data.accountId,
          categoryId: data.categoryId,
          date: data.date,
        });
        return { id: String(created.id) };
      },
      deleteTransaction: (id) => s.deleteTransaction(id),
    };
  },
  getFitnessSnapshot: () => {
    const s = useFitnessStore.getState();
    return {
      dailyLogs: s.dailyLogs,
      addWater: async (ml) => {
        await s.incrementWater(ml);
      },
      logMeal: async (data) => {
        const created = await s.addMealLog({
          name: data.name,
          calories: data.calories,
          proteinG: data.proteinG,
          carbsG: data.carbsG,
          fatG: data.fatG,
          mealType: data.mealType,
          isJunk: data.isJunk,
          date: data.date,
        });
        return { id: String(created.id) };
      },
      deleteMealLog: (id) => s.deleteMealLog(id),
      logWorkout: async (data) => {
        const created = await s.addWorkoutSession({
          title: data.title,
          workoutType: data.workoutType,
          durationMinutes: data.durationMinutes,
          estimatedCaloriesBurned: data.estimatedCaloriesBurned,
          date: data.date,
          exercises: [],
        });
        return { id: String(created.id) };
      },
      deleteWorkout: (id) => s.deleteWorkoutSession(id),
    };
  },
  getTaskSnapshot: () => {
    const s = useTaskStore.getState();
    return {
      tasks: s.tasks,
      createTask: async (data) => {
        const created = await s.addTask({
          title: data.title,
          priority: data.priority,
          due_date: data.due_date,
        });
        return { id: String(created.id) };
      },
      deleteTask: (id) => s.removeTask(id),
    };
  },
};
