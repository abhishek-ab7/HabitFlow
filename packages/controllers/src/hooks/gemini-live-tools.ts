import type { GeminiLiveFunctionCall, GeminiLiveFunctionResponse } from '@habitflow/ai-contracts';
import {
  calculateFriendLedgerGroups,
  computeCreditCardSummary,
  getIstIsoDate,
  type CreditCardStatement,
  type DebtRecord,
  type EmiTracker,
  type FinanceAccount,
  type FinanceBudget,
  type FinanceRecurringBill,
  type FinanceSipPlan,
  type FinanceTransaction,
  type FriendLedgerGroup,
  type MealType,
  type MonthlyCommitment,
  type WorkoutType,
} from '@habitflow/core';
import { useFinanceStore } from '../stores/finance-store';
import { useFitnessStore } from '../stores/fitness-store';
import { useGoalStore } from '../stores/goal-store';
import { useHabitStore } from '../stores/habit-store';
import { useTaskStore } from '../stores/task-store';

export type LiveActionDomain = 'finance' | 'habit' | 'fitness' | 'task';

export interface LiveDomainStoresAdapter {
  getHabitsSnapshot: () => {
    habits: Array<{ id: string; name: string; archived?: boolean; currentStreak?: number }>;
    completions: Array<{ habitId: string; date?: string; completed?: boolean }>;
    toggleHabit: (habitId: string, date: string) => Promise<void>;
  };
  getFinanceSnapshot: () => {
    accounts: FinanceAccount[];
    categories: Array<{ id: string; name: string; type?: string }>;
    transactions: FinanceTransaction[];
    budgets?: FinanceBudget[];
    creditCardStatements?: CreditCardStatement[];
    recurringBills?: FinanceRecurringBill[];
    emiTrackers?: EmiTracker[];
    sipPlans?: FinanceSipPlan[];
    commitments?: MonthlyCommitment[];
    debtRecords?: DebtRecord[];
    createTransaction: (data: {
      title: string;
      amount: number;
      type: 'expense' | 'income';
      accountId: string;
      categoryId: string;
      date: string;
    }) => Promise<{ id: string }>;
    deleteTransaction: (id: string) => Promise<void>;
    createDebtRecord?: (data: {
      personName: string;
      title: string;
      direction: 'lent' | 'borrowed';
      principalAmount: number;
      date: string;
    }) => Promise<{ id: string }>;
    deleteDebtRecord?: (id: string) => Promise<void>;
  };
  getFitnessSnapshot: () => {
    dailyLogs: Array<{
      date: string;
      waterMl?: number;
      steps?: number;
      weightKg?: number | null;
      sleepHours?: number | null;
    }>;
    mealLogs?: Array<{ id: string; name: string; calories: number; proteinG: number; mealType: string; date: string }>;
    workoutSessions?: Array<{ id: string; title: string; durationMinutes: number; workoutType: string; date: string }>;
    supplementInventory?: Array<{ name: string; currentStock?: number; remainingServings?: number }>;
    addWater: (ml: number) => Promise<void>;
    logMeal: (data: {
      name: string;
      calories: number;
      proteinG: number;
      carbsG: number;
      fatG: number;
      mealType: MealType;
      isJunk: boolean;
      date: string;
    }) => Promise<{ id: string }>;
    deleteMealLog: (id: string) => Promise<void>;
    logWorkout: (data: {
      title: string;
      workoutType: WorkoutType;
      durationMinutes: number;
      estimatedCaloriesBurned: number;
      date: string;
      exercises: never[];
    }) => Promise<{ id: string }>;
    deleteWorkout: (id: string) => Promise<void>;
  };
  getTaskSnapshot: () => {
    tasks: Array<{
      id: string;
      title: string;
      status?: string;
      priority?: string;
      dueDate?: string | null;
      due_date?: string | null;
    }>;
    createTask: (data: {
      title: string;
      priority: 'low' | 'medium' | 'high';
      due_date?: string;
    }) => Promise<{ id: string }>;
    toggleTask?: (id: string) => Promise<void>;
    deleteTask: (id: string) => Promise<void>;
  };
  getGoalSnapshot?: () => {
    goals: Array<{ id: string; title: string; status?: string; deadline?: string; archived?: boolean }>;
    milestones: Array<{ id: string; goalId: string; title: string; completed?: boolean }>;
  };
}

export const DEFAULT_DOMAIN_STORES: LiveDomainStoresAdapter = {
  getHabitsSnapshot: () => {
    const s = useHabitStore.getState();
    return {
      habits: s.habits,
      completions: s.completions,
      toggleHabit: async (habitId, date) => {
        await s.toggleCompletion(habitId, date);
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
      recurringBills: s.financeRecurringBills,
      emiTrackers: s.emiTrackers,
      sipPlans: s.financeSipPlans,
      commitments: s.monthlyCommitments,
      debtRecords: s.debtRecords,
      createTransaction: (data) => s.createTransaction(data),
      deleteTransaction: (id) => s.deleteTransaction(id),
      createDebtRecord: async (data) =>
        s.createDebtRecord({
          personName: data.personName,
          title: data.title,
          direction: data.direction,
          principalAmount: data.principalAmount,
          totalRepaidAmount: 0,
          remainingAmount: data.principalAmount,
          startDate: data.date,
          repaymentSchedule: 'lump_sum',
          status: 'active',
          color: '#8b5cf6',
        }),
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
        await s.addWater(ml);
      },
      logMeal: (data) => s.logMeal(data),
      deleteMealLog: (id) => s.deleteMealLog(id),
      logWorkout: (data) => s.logWorkout(data),
      deleteWorkout: (id) => s.deleteWorkout(id),
    };
  },
  getTaskSnapshot: () => {
    const s = useTaskStore.getState();
    return {
      tasks: s.tasks,
      createTask: (data) => s.createTask(data),
      toggleTask: async (id) => {
        await s.toggleTask(id);
      },
      deleteTask: (id) => s.deleteTask(id),
    };
  },
  getGoalSnapshot: () => {
    const s = useGoalStore.getState();
    return { goals: s.goals, milestones: s.milestones };
  },
};

export async function executeGeminiLiveToolCall(params: {
  call: GeminiLiveFunctionCall;
  stores: LiveDomainStoresAdapter;
  recordUndoableAction: (label: string, domain: LiveActionDomain, undo: () => Promise<void>) => void;
}): Promise<GeminiLiveFunctionResponse> {
  const { call, stores, recordUndoableAction } = params;
  const todayIso = getIstIsoDate();
  const monthKey = todayIso.slice(0, 7);
  const args = call.args ?? {};

  try {
    if (call.name === 'get_daily_summary') {
      const habitState = stores.getHabitsSnapshot();
      const fin = stores.getFinanceSnapshot();
      const fit = stores.getFitnessSnapshot();
      const taskState = stores.getTaskSnapshot();
      const goalState = stores.getGoalSnapshot?.();

      const activeHabits = habitState.habits.filter((h) => !h.archived);
      const doneIds = new Set(
        habitState.completions
          .filter((c) => (c.date ?? '').slice(0, 10) === todayIso && c.completed)
          .map((c) => c.habitId)
      );
      const activeTxs = fin.transactions.filter((t) => !t.deletedAt && (t.monthKey || t.date.slice(0, 7)) === monthKey);
      const monthSpent = activeTxs.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount || 0), 0);
      const monthIncome = activeTxs.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount || 0), 0);
      const monthBudget = (fin.budgets ?? []).find((b) => !b.deletedAt && b.monthKey === monthKey);
      const todayLog = fit.dailyLogs.find((l) => l.date === todayIso);
      const todayMeals = (fit.mealLogs ?? []).filter((m) => m.date.slice(0, 10) === todayIso);
      const caloriesToday = todayMeals.reduce((s, m) => s + Number(m.calories || 0), 0);
      const proteinToday = todayMeals.reduce((s, m) => s + Number(m.proteinG || 0), 0);
      const openTasks = taskState.tasks.filter((t) => t.status !== 'done').slice(0, 8);
      const activeGoals = (goalState?.goals ?? []).filter((g) => !g.archived && g.status !== 'completed');

      return {
        id: call.id,
        name: call.name,
        response: {
          todayIso,
          habitsCompleted: doneIds.size,
          habitsTotal: activeHabits.length,
          remainingHabits: activeHabits.filter((h) => !doneIds.has(h.id)).map((h) => h.name).slice(0, 8),
          monthlyExpenseInr: Math.round(monthSpent),
          monthlyIncomeInr: Math.round(monthIncome),
          monthlyBudgetInr: Math.round(monthBudget?.totalBudget ?? 0),
          waterMlToday: todayLog?.waterMl ?? 0,
          stepsToday: todayLog?.steps ?? 0,
          caloriesToday: Math.round(caloriesToday),
          proteinGToday: Math.round(proteinToday),
          openTasksCount: taskState.tasks.filter((t) => t.status !== 'done').length,
          openTasks: openTasks.map((t) => t.title),
          activeGoalsCount: activeGoals.length,
        },
      };
    }

    if (call.name === 'get_credit_cards_and_bills') {
      const fin = stores.getFinanceSnapshot();
      const query = String(args.query ?? '').trim().toLowerCase();
      const matches = (name?: string) => !query || (name ?? '').toLowerCase().includes(query);

      const creditCards = fin.accounts
        .filter((a) => a.type === 'credit_card' && !a.archived && !a.deletedAt && matches(a.name))
        .map((card) => {
          const summary = computeCreditCardSummary({
            account: card,
            transactions: fin.transactions,
            persistedStatements: fin.creditCardStatements ?? [],
            referenceDate: todayIso,
          });
          return {
            name: card.name,
            billedDueAmountInr: Math.round(summary.billedDueTotal),
            currentStatementDueInr: Math.round(summary.currentBilledStatement?.remainingDue ?? 0),
            currentStatementTotalInr: Math.round(summary.currentBilledStatement?.totalDue ?? 0),
            currentStatementPaidInr: Math.round(summary.currentBilledStatement?.paidAmount ?? 0),
            statementStatus: summary.currentBilledStatement?.status ?? 'unbilled',
            unbilledSpendInr: Math.round(summary.unbilledCycle.amount),
            totalOutstandingInr: Math.round(summary.totalOutstanding),
            creditLimitInr: Math.round(summary.creditLimit),
            availableCreditInr: Math.round(summary.availableCredit),
            utilizationPercent: Math.round(summary.utilizationPercent),
            nextDueDate: summary.nextDueDate,
            daysUntilDue: summary.daysUntilDue,
          };
        });

      const recurringBills = (fin.recurringBills ?? [])
        .filter((b) => b.isActive && !b.deletedAt && matches(b.name))
        .map((b) => ({
          name: b.name,
          amountInr: Math.round(b.amount),
          dueDayOfMonth: b.dueDayOfMonth,
          cadence: b.cadence,
          paidThisMonth: b.lastPaidMonthKey === monthKey,
        }));

      const activeEmis = (fin.emiTrackers ?? [])
        .filter((e) => e.status === 'active' && !e.deletedAt && (matches(e.loanName) || matches(e.lenderName)))
        .map((e) => ({
          loanName: e.loanName,
          lenderName: e.lenderName,
          emiAmountInr: Math.round(e.emiAmount),
          billingDayOfMonth: e.billingDayOfMonth,
          remainingMonths: Math.max(0, e.tenureMonths - e.paidMonths),
        }));

      const sipPlans = (fin.sipPlans ?? [])
        .filter((s) => s.isActive && !s.deletedAt && matches(s.name))
        .map((s) => ({
          name: s.name,
          monthlyAmountInr: Math.round(s.monthlyAmount),
          currentValueInr: Math.round(s.currentValue),
          sipDayOfMonth: s.sipDayOfMonth,
        }));

      const commitments = (fin.commitments ?? [])
        .filter((c) => c.isActive && !c.deletedAt && (matches(c.title) || matches(c.recipientName)))
        .map((c) => ({
          title: c.title,
          recipientName: c.recipientName,
          monthlyTargetAmountInr: Math.round(c.monthlyTargetAmount),
          dueDayOfMonth: c.dueDayOfMonth,
        }));

      return {
        id: call.id,
        name: call.name,
        response: { creditCards, recurringBills, activeEmis, sipPlans, commitments },
      };
    }

    if (call.name === 'get_friends_and_debts') {
      const fin = stores.getFinanceSnapshot();
      const personQuery = String(args.personName ?? '').trim().toLowerCase();
      const activeDebts = (fin.debtRecords ?? []).filter(
        (d) => !d.deletedAt && (!personQuery || d.personName.toLowerCase().includes(personQuery))
      );
      const groups: FriendLedgerGroup[] = calculateFriendLedgerGroups(activeDebts);
      return {
        id: call.id,
        name: call.name,
        response: {
          friendGroups: groups.map((g: FriendLedgerGroup) => ({
            friendName: g.friendName,
            netBalanceInr: Math.round(g.everydayNet + g.longTermNetPosition),
            everydayLentInr: Math.round(g.everydayLentRemaining),
            everydayBorrowedInr: Math.round(g.everydayBorrowedRemaining),
            longTermNetInr: Math.round(g.longTermNetPosition),
            hasActiveEntries: g.hasActiveEntries,
          })),
          records: activeDebts
            .filter((d) => d.status === 'active')
            .slice(0, 20)
            .map((d) => ({
              personName: d.personName,
              title: d.title,
              direction: d.direction,
              remainingAmountInr: Math.round(d.remainingAmount),
              principalAmountInr: Math.round(d.principalAmount),
              dueDate: d.targetSettlementDate ?? null,
            })),
        },
      };
    }

    if (call.name === 'get_accounts_and_transactions') {
      const fin = stores.getFinanceSnapshot();
      const query = String(args.query ?? '').trim().toLowerCase();
      const limit = Math.min(25, Math.max(1, Number(args.limit ?? 15)));
      const catMap = new Map(fin.categories.map((c) => [c.id, c.name]));

      const accounts = fin.accounts
        .filter((a) => !a.archived && !a.deletedAt && (!query || a.name.toLowerCase().includes(query)))
        .map((a) => ({
          name: a.name,
          type: a.type,
          balanceInr: Math.round(Number(a.balance ?? 0)),
          creditLimitInr: a.creditLimit ?? null,
        }));

      const transactions = fin.transactions
        .filter((t) => {
          if (t.deletedAt) return false;
          if (!query) return true;
          const cat = (catMap.get(t.categoryId) ?? '').toLowerCase();
          return (
            t.title.toLowerCase().includes(query) ||
            (t.merchantName ?? '').toLowerCase().includes(query) ||
            cat.includes(query)
          );
        })
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, limit)
        .map((t) => ({
          title: t.title,
          amountInr: Math.round(Number(t.amount ?? 0)),
          type: t.type,
          date: t.date,
          category: catMap.get(t.categoryId) ?? 'Other',
        }));

      return { id: call.id, name: call.name, response: { accounts, transactions } };
    }

    if (call.name === 'get_habits_tasks_goals_details') {
      const domain = String(args.domain ?? 'all');
      const habitState = stores.getHabitsSnapshot();
      const taskState = stores.getTaskSnapshot();
      const fit = stores.getFitnessSnapshot();
      const goalState = stores.getGoalSnapshot?.();

      const doneIds = new Set(
        habitState.completions
          .filter((c) => (c.date ?? '').slice(0, 10) === todayIso && c.completed)
          .map((c) => c.habitId)
      );

      const response: Record<string, unknown> = { todayIso };
      if (domain === 'all' || domain === 'habits') {
        response.habits = habitState.habits
          .filter((h) => !h.archived)
          .map((h) => ({ name: h.name, doneToday: doneIds.has(h.id), currentStreak: h.currentStreak ?? 0 }));
      }
      if (domain === 'all' || domain === 'tasks') {
        response.openTasks = taskState.tasks
          .filter((t) => t.status !== 'done')
          .slice(0, 15)
          .map((t) => ({ title: t.title, priority: t.priority, dueDate: t.dueDate ?? t.due_date ?? null }));
      }
      if (domain === 'all' || domain === 'goals') {
        response.goals = (goalState?.goals ?? [])
          .filter((g) => !g.archived)
          .map((g) => {
            const ms = (goalState?.milestones ?? []).filter((m) => m.goalId === g.id);
            return {
              title: g.title,
              status: g.status,
              deadline: g.deadline,
              milestonesDone: ms.filter((m) => m.completed).length,
              milestonesTotal: ms.length,
            };
          });
      }
      if (domain === 'all' || domain === 'fitness') {
        const todayLog = fit.dailyLogs.find((l) => l.date === todayIso);
        response.fitness = {
          waterMl: todayLog?.waterMl ?? 0,
          steps: todayLog?.steps ?? 0,
          weightKg: todayLog?.weightKg ?? null,
          sleepHours: todayLog?.sleepHours ?? null,
          mealsToday: (fit.mealLogs ?? []).filter((m) => m.date.slice(0, 10) === todayIso).map((m) => ({
            name: m.name,
            calories: m.calories,
            proteinG: m.proteinG,
          })),
          recentWorkouts: (fit.workoutSessions ?? []).slice(0, 5).map((w) => ({
            title: w.title,
            durationMinutes: w.durationMinutes,
            date: w.date,
          })),
          supplements: (fit.supplementInventory ?? []).map((s) => ({
            name: s.name,
            remainingServings: s.remainingServings ?? s.currentStock ?? null,
          })),
        };
      }
      return { id: call.id, name: call.name, response };
    }

    if (call.name === 'log_expense') {
      const fin = stores.getFinanceSnapshot();
      const amount = Number(args.amount ?? 0);
      const title = String(args.title ?? 'Expense').trim() || 'Expense';
      const txType = args.txType === 'income' ? 'income' : 'expense';
      if (!Number.isFinite(amount) || amount <= 0) {
        return { id: call.id, name: call.name, response: { ok: false, error: 'Invalid amount' } };
      }
      const defaultAcc = fin.accounts.find((a) => a.isDefault) ?? fin.accounts[0];
      const catHint = String(args.categoryName ?? '').toLowerCase();
      const matchedCat =
        fin.categories.find((c) => c.name.toLowerCase().includes(catHint) && catHint.length > 0) ??
        fin.categories.find((c) => c.type === txType) ??
        fin.categories[0];

      const created = await fin.createTransaction({
        title,
        amount,
        type: txType,
        accountId: defaultAcc?.id ?? '',
        categoryId: matchedCat?.id ?? '',
        date: todayIso,
      });
      recordUndoableAction(`${txType === 'income' ? '+' : '-'}₹${Math.round(amount)} · ${title}`, 'finance', async () => {
        await stores.getFinanceSnapshot().deleteTransaction(created.id);
      });
      return { id: call.id, name: call.name, response: { ok: true, id: created.id, title, amount, txType } };
    }

    if (call.name === 'complete_habit') {
      const habitState = stores.getHabitsSnapshot();
      const query = String(args.habitName ?? '').trim().toLowerCase();
      const match = habitState.habits.find((h) => !h.archived && h.name.toLowerCase().includes(query));
      if (!match) {
        return { id: call.id, name: call.name, response: { ok: false, error: `No habit matching "${query}"` } };
      }
      await habitState.toggleHabit(match.id, todayIso);
      recordUndoableAction(`Habit done: ${match.name}`, 'habit', async () => {
        await stores.getHabitsSnapshot().toggleHabit(match.id, todayIso);
      });
      return { id: call.id, name: call.name, response: { ok: true, habitName: match.name } };
    }

    if (call.name === 'complete_task') {
      const taskState = stores.getTaskSnapshot();
      const query = String(args.taskTitle ?? '').trim().toLowerCase();
      const match = taskState.tasks.find((t) => t.status !== 'done' && t.title.toLowerCase().includes(query));
      if (!match || !taskState.toggleTask) {
        return { id: call.id, name: call.name, response: { ok: false, error: `No open task matching "${query}"` } };
      }
      await taskState.toggleTask(match.id);
      recordUndoableAction(`Task done: ${match.title}`, 'task', async () => {
        await stores.getTaskSnapshot().toggleTask?.(match.id);
      });
      return { id: call.id, name: call.name, response: { ok: true, title: match.title } };
    }

    if (call.name === 'add_friend_debt_entry') {
      const fin = stores.getFinanceSnapshot();
      const personName = String(args.personName ?? '').trim();
      const amount = Number(args.amount ?? 0);
      const direction = args.direction === 'borrowed' ? 'borrowed' : 'lent';
      const title = String(args.title ?? `${direction === 'lent' ? 'Lent to' : 'Borrowed from'} ${personName}`).trim();
      if (!personName || !Number.isFinite(amount) || amount <= 0 || !fin.createDebtRecord) {
        return { id: call.id, name: call.name, response: { ok: false, error: 'Invalid friend debt entry' } };
      }
      const created = await fin.createDebtRecord({ personName, title, direction, principalAmount: amount, date: todayIso });
      recordUndoableAction(
        `${personName}: ${direction === 'lent' ? 'owes you' : 'you owe'} ₹${Math.round(amount)}`,
        'finance',
        async () => {
          await stores.getFinanceSnapshot().deleteDebtRecord?.(created.id);
        }
      );
      return { id: call.id, name: call.name, response: { ok: true, id: created.id, personName, amount, direction } };
    }

    if (call.name === 'log_water') {
      const ml = Number(args.ml ?? 0);
      if (!Number.isFinite(ml) || ml <= 0) {
        return { id: call.id, name: call.name, response: { ok: false, error: 'Invalid ml' } };
      }
      await stores.getFitnessSnapshot().addWater(ml);
      recordUndoableAction(`+${Math.round(ml)} ml water`, 'fitness', async () => {
        await stores.getFitnessSnapshot().addWater(-ml);
      });
      return { id: call.id, name: call.name, response: { ok: true, ml } };
    }

    if (call.name === 'log_meal') {
      const name = String(args.name ?? 'Meal').trim() || 'Meal';
      const calories = Math.max(0, Number(args.calories ?? 0));
      const proteinG = Math.max(0, Number(args.proteinG ?? 0));
      const mealType = (['breakfast', 'lunch', 'dinner', 'snack'].includes(String(args.mealType))
        ? String(args.mealType)
        : 'snack') as MealType;
      const created = await stores.getFitnessSnapshot().logMeal({
        name,
        calories,
        proteinG,
        carbsG: 0,
        fatG: 0,
        mealType,
        isJunk: false,
        date: todayIso,
      });
      recordUndoableAction(`Meal: ${name} (${Math.round(calories)} kcal)`, 'fitness', async () => {
        await stores.getFitnessSnapshot().deleteMealLog(created.id);
      });
      return { id: call.id, name: call.name, response: { ok: true, id: created.id, name, calories } };
    }

    if (call.name === 'log_workout') {
      const title = String(args.title ?? 'Workout').trim() || 'Workout';
      const durationMinutes = Math.max(1, Number(args.durationMinutes ?? 30));
      const workoutType = String(args.workoutType || 'strength') as WorkoutType;
      const created = await stores.getFitnessSnapshot().logWorkout({
        title,
        workoutType,
        durationMinutes,
        estimatedCaloriesBurned: Math.round(durationMinutes * 6),
        date: todayIso,
        exercises: [],
      });
      recordUndoableAction(`Workout: ${title} (${durationMinutes}m)`, 'fitness', async () => {
        await stores.getFitnessSnapshot().deleteWorkout(created.id);
      });
      return { id: call.id, name: call.name, response: { ok: true, id: created.id, title, durationMinutes } };
    }

    if (call.name === 'create_task') {
      const title = String(args.title ?? 'New Task').trim() || 'New Task';
      const priority = args.priority === 'high' || args.priority === 'low' ? args.priority : 'medium';
      const dueDate = typeof args.dueDate === 'string' && args.dueDate ? args.dueDate : undefined;
      const created = await stores.getTaskSnapshot().createTask({ title, priority, due_date: dueDate });
      recordUndoableAction(`Task: ${title}`, 'task', async () => {
        await stores.getTaskSnapshot().deleteTask(created.id);
      });
      return { id: call.id, name: call.name, response: { ok: true, id: created.id, title } };
    }

    return { id: call.id, name: call.name, response: { ok: false, error: `Unknown tool: ${call.name}` } };
  } catch (err) {
    return {
      id: call.id,
      name: call.name,
      response: { ok: false, error: err instanceof Error ? err.message : 'Tool failed' },
    };
  }
}
