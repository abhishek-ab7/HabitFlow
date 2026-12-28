import type { LiveDomainStoresAdapter } from '@habitflow/controllers';
import { useFinanceStore } from '@/lib/stores/finance-store';
import { useFitnessStore } from '@/lib/stores/fitness';
import { useGoalStore } from '@/lib/stores/goal-store';
import { useHabitStore } from '@/lib/stores/habit-store';
import { useTaskStore } from '@/lib/stores/task-store';

export async function hydrateWebLiveStores() {
  const habits = useHabitStore.getState();
  const goals = useGoalStore.getState();
  await Promise.all([
    useFinanceStore.getState().loadFinanceData(undefined, false),
    useFitnessStore.getState().loadFitnessData(undefined, false),
    habits.loadHabits(false), habits.loadAllCompletions(),
    useTaskStore.getState().loadTasks(false), goals.loadGoals(false), goals.loadAllMilestones(false),
  ]);
}

export const webLiveDomainStores: LiveDomainStoresAdapter = {
  getHabitsSnapshot: () => {
    const s = useHabitStore.getState();
    return { ...s, toggleHabit: s.toggle };
  },
  getFinanceSnapshot: () => {
    const s = useFinanceStore.getState();
    return {
      ...s,
      categorizationRules: s.categorizationRules,
      createTransaction: s.addTransaction,
      createDebtRecord: data => s.addDebtRecord({
        personName: data.personName, title: data.title, direction: data.direction,
        principalAmount: data.principalAmount, startDate: data.date,
        repaymentSchedule: 'lump_sum', color: '#8b5cf6',
      }),
    };
  },
  getFitnessSnapshot: () => {
    const s = useFitnessStore.getState();
    return {
      ...s, addWater: s.incrementWater, logMeal: s.addMealLog,
      logWorkout: s.addWorkoutSession, deleteWorkout: s.deleteWorkoutSession,
    };
  },
  getTaskSnapshot: () => {
    const s = useTaskStore.getState();
    return { ...s, createTask: s.addTask, toggleTask: s.toggleTaskComplete, deleteTask: s.removeTask };
  },
  getGoalSnapshot: useGoalStore.getState,
};
