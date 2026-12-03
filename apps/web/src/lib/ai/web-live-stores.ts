import type { LiveDomainStoresAdapter } from '@habitflow/controllers';
import { getIstIsoDate } from '@habitflow/core';
import { useFinanceStore } from '@/lib/stores/finance-store';
import { useFitnessStore } from '@/lib/stores/fitness';
import { useGoalStore } from '@/lib/stores/goal-store';
import { useHabitStore } from '@/lib/stores/habit-store';
import { useTaskStore } from '@/lib/stores/task-store';

export function hydrateWebLiveStores(): void {
  const fin = useFinanceStore.getState();
  if (!fin.accounts.length) void Promise.resolve(fin.loadFinanceData(undefined, false)).catch(() => {});
  const fit = useFitnessStore.getState();
  if (!fit.hasLoaded) void Promise.resolve(fit.loadFitnessData(undefined, false)).catch(() => {});
  const hab = useHabitStore.getState();
  if (!hab.habits.length) void Promise.resolve(hab.loadHabits(false)).catch(() => {});
  if (!hab.completions.length) {
    const today = getIstIsoDate();
    void Promise.resolve(hab.loadCompletions(today, today)).catch(() => {});
  }
  const tsk = useTaskStore.getState();
  if (!tsk.tasks.length) void Promise.resolve(tsk.loadTasks(false)).catch(() => {});
  const gl = useGoalStore.getState();
  if (!gl.goals.length) void Promise.resolve(gl.loadGoals(false)).catch(() => {});
  if (!gl.milestones.length) void Promise.resolve(gl.loadAllMilestones(false)).catch(() => {});
}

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
      budgets: s.budgets,
      creditCardStatements: s.creditCardStatements,
      recurringBills: s.recurringBills,
      emiTrackers: s.emiTrackers,
      sipPlans: s.sipPlans,
      commitments: s.commitments,
      debtRecords: s.debtRecords,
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
      createDebtRecord: async (data) => {
        const created = await s.addDebtRecord({
          personName: data.personName,
          title: data.title,
          direction: data.direction,
          principalAmount: data.principalAmount,
          startDate: data.date,
          repaymentSchedule: 'lump_sum',
          color: '#8b5cf6',
        });
        return { id: String(created.id) };
      },
      deleteDebtRecord: (id) => s.deleteDebtRecord(id),
    };
  },
  getFitnessSnapshot: () => {
    const s = useFitnessStore.getState();
    return {
      dailyLogs: s.dailyLogs,
      mealLogs: s.mealLogs,
      workoutSessions: s.workoutSessions,
      supplementInventory: s.supplementInventory,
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
      toggleTask: async (id) => {
        await s.toggleTaskComplete(id);
      },
      deleteTask: (id) => s.removeTask(id),
    };
  },
  getGoalSnapshot: () => {
    const s = useGoalStore.getState();
    return { goals: s.goals, milestones: s.milestones };
  },
};
