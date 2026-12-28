import type { LiveDomainStoresAdapter } from '@habitflow/ai-contracts';
export { executeGeminiLiveToolCall, type LiveActionDomain, type LiveDomainStoresAdapter } from '@habitflow/ai-contracts';
import { useFinanceStore } from '../stores/finance-store';
import { useFitnessStore } from '../stores/fitness-store';
import { useGoalStore } from '../stores/goal-store';
import { useHabitStore } from '../stores/habit-store';
import { useTaskStore } from '../stores/task-store';

export const DEFAULT_DOMAIN_STORES: LiveDomainStoresAdapter = {
  getHabitsSnapshot: () => {
    const s = useHabitStore.getState();
    return { ...s, toggleHabit: s.toggleCompletion };
  },
  getFinanceSnapshot: () => {
    const s = useFinanceStore.getState();
    return { ...s, recurringBills: s.financeRecurringBills, sipPlans: s.financeSipPlans,
      commitments: s.monthlyCommitments,
      categorizationRules: s.financeCategorizationRules,
      createDebtRecord: data => s.createDebtRecord({
        ...data, totalRepaidAmount: 0, remainingAmount: data.principalAmount,
        startDate: data.date, repaymentSchedule: 'lump_sum', status: 'active', color: '#8b5cf6',
      }),
    };
  },
  getFitnessSnapshot: useFitnessStore.getState,
  getTaskSnapshot: useTaskStore.getState,
  getGoalSnapshot: useGoalStore.getState,
};

export async function hydrateLiveStores() {
  await Promise.all([
    useHabitStore.getState().loadHabits(), useFinanceStore.getState().loadFinance(),
    useFitnessStore.getState().loadFitness(), useTaskStore.getState().loadTasks(),
    useGoalStore.getState().loadGoals(),
  ]);
}
