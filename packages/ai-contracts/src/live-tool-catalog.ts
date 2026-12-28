import { z } from 'zod';
import type { GeminiLiveFunctionCall, GeminiLiveFunctionResponse } from './gemini-live';
import {
  calculateFriendLedgerGroups,
  calculateCurrentStreak,
  calculateMonthlySummary,
  checkAiFinanceAccess,
  evaluateAiFinanceWrite,
  isCountableCompletion,
  sanitizeFinanceContextForAi,
  type AiFinanceWriteProposal,
  type Habit,
  type HabitCompletion,
  type DebtInstallment,
  type FinanceCategorizationRule,
  type FinanceCategory,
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
export type LiveActionDomain = 'finance' | 'habit' | 'fitness' | 'task';

export interface LiveDomainStoresAdapter {
  getHabitsSnapshot: () => {
    habits: Habit[];
    completions: HabitCompletion[];
    toggleHabit: (habitId: string, date: string) => Promise<unknown>;
  };
  getFinanceSnapshot: () => {
    accounts: FinanceAccount[];
    categories: FinanceCategory[];
    transactions: FinanceTransaction[];
    debtInstallments?: DebtInstallment[];
    budgets?: FinanceBudget[];
    creditCardStatements?: CreditCardStatement[];
    recurringBills?: FinanceRecurringBill[];
    emiTrackers?: EmiTracker[];
    sipPlans?: FinanceSipPlan[];
    commitments?: MonthlyCommitment[];
    debtRecords?: DebtRecord[];
    categorizationRules?: FinanceCategorizationRule[];
    createTransaction: (data: {
      title: string;
      amount: number;
      type: 'expense' | 'income';
      accountId: string;
      categoryId: string;
      date: string;
    }) => Promise<{ id: string }>;
    deleteTransaction: (id: string) => Promise<unknown>;
    createDebtRecord?: (data: {
      personName: string;
      title: string;
      direction: 'lent' | 'borrowed';
      principalAmount: number;
      date: string;
    }) => Promise<{ id: string }>;
    deleteDebtRecord?: (id: string) => Promise<unknown>;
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
    addWater: (ml: number, date: string) => Promise<unknown>;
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
    deleteMealLog: (id: string) => Promise<unknown>;
    logWorkout: (data: {
      title: string;
      workoutType: WorkoutType;
      durationMinutes: number;
      estimatedCaloriesBurned: number;
      date: string;
      exercises: never[];
    }) => Promise<{ id: string }>;
    deleteWorkout: (id: string) => Promise<unknown>;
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
    toggleTask?: (id: string) => Promise<unknown>;
    deleteTask: (id: string) => Promise<unknown>;
  };
  getGoalSnapshot?: () => {
    goals: Array<{ id: string; title: string; status?: string; deadline?: string; archived?: boolean }>;
    milestones: Array<{ id: string; goalId: string; title: string; completed?: boolean }>;
  };
  /** Optional privacy state gate for finance AI read/write tools. */
  getFinancePrivacyState?: () => {
    showFinance: boolean;
    isFinanceLocked: boolean;
    aiFinanceOptIn: boolean;
  };
  /** Optional user confirmation prompt when an AI finance write is not covered by an approved rule. */
  requestFinanceWriteConfirmation?: (proposal: AiFinanceWriteProposal) => Promise<boolean>;
}

interface ToolContext {
  call: GeminiLiveFunctionCall;
  stores: LiveDomainStoresAdapter;
  recordUndoableAction: (label: string, domain: LiveActionDomain, undo: () => Promise<void>) => void;
}

function tool<S extends z.ZodObject>(description: string, schema: S,
  run: (args: z.output<S>, context: ToolContext) => Promise<Record<string, unknown>>) {
  const json = z.toJSONSchema(schema);
  const properties = Object.fromEntries(Object.entries(json.properties ?? {}).map(([name, field]) => {
    const { type, enum: choices, description } = field as { type: string; enum?: string[]; description?: string };
    return [name, { type: type.toUpperCase(), enum: choices, description }];
  }));
  return {
    description,
    parameters: { type: 'OBJECT', properties, required: json.required },
    execute: async (context: ToolContext) => ({
      id: context.call.id, name: context.call.name,
      response: await run(schema.parse(context.call.args), context),
    }),
  };
}

const name = z.string().trim().min(1);
const positive = z.number().positive();
const catalog = {
  get_daily_summary: tool(
    "Read today's habits progress, safe-to-spend INR budget, total monthly income/spend, water/calories/protein/steps/weight, open tasks, and active goals.",
    z.object({}),
    async (_args, { stores }) => {
      const todayIso = getIstIsoDate();
      const monthKey = todayIso.slice(0, 7);
      const habitState = stores.getHabitsSnapshot();
      const fin = stores.getFinanceSnapshot();
      const fit = stores.getFitnessSnapshot();
      const taskState = stores.getTaskSnapshot();
      const goalState = stores.getGoalSnapshot?.();

      const activeHabits = habitState.habits.filter((h) => !h.archived);
      const doneIds = new Set(
        habitState.completions
          .filter((c) => (c.date ?? '').slice(0, 10) === todayIso && isCountableCompletion(c))
          .map((c) => c.habitId)
      );
      const month = calculateMonthlySummary({
        monthKey, transactions: fin.transactions, categories: fin.categories, budgets: fin.budgets ?? [],
        commitments: fin.commitments ?? [], emiTrackers: fin.emiTrackers ?? [], debtRecords: fin.debtRecords ?? [],
        debtInstallments: fin.debtInstallments ?? [], recurringBills: fin.recurringBills ?? [],
        sipPlans: fin.sipPlans ?? [], referenceDate: todayIso,
      });
      const todayLog = fit.dailyLogs.find((l) => l.date === todayIso);
      const todayMeals = (fit.mealLogs ?? []).filter((m) => m.date.slice(0, 10) === todayIso);
      const caloriesToday = todayMeals.reduce((s, m) => s + Number(m.calories || 0), 0);
      const proteinToday = todayMeals.reduce((s, m) => s + Number(m.proteinG || 0), 0);
      const openTasks = taskState.tasks.filter((t) => t.status !== 'done' && t.status !== 'archived').slice(0, 8);
      const activeGoals = (goalState?.goals ?? []).filter((g) => !g.archived && g.status !== 'completed');

      return {
        todayIso,
        habitsCompleted: activeHabits.filter(h => doneIds.has(h.id)).length,
        habitsTotal: activeHabits.length,
        remainingHabits: activeHabits.filter((h) => !doneIds.has(h.id)).map((h) => h.name).slice(0, 8),
        monthlyExpenseInr: Math.round(month.totalSpent),
        monthlyIncomeInr: Math.round(month.totalIncome),
        monthlyBudgetInr: Math.round(month.monthlyBudget),
        safeToSpendDailyInr: month.safeToSpendDaily,
        waterMlToday: todayLog?.waterMl ?? 0,
        stepsToday: todayLog?.steps ?? 0,
        caloriesToday: Math.round(caloriesToday),
        proteinGToday: Math.round(proteinToday),
        openTasksCount: taskState.tasks.filter((t) => t.status !== 'done' && t.status !== 'archived').length,
        openTasks: openTasks.map((t) => t.title),
        activeGoalsCount: activeGoals.length,
      };
    },
  ),
  get_credit_cards_and_bills: tool(
    "Read detailed credit card bill/statement amounts (billed due, unbilled spend, total outstanding, due date, credit limit, utilization), plus recurring bills, active EMIs, SIP plans, and monthly commitments.",
    z.object({ query: z.string().optional() }),
    async (args, { stores }) => {
      const todayIso = getIstIsoDate();
      const monthKey = todayIso.slice(0, 7);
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

      return { creditCards, recurringBills, activeEmis, sipPlans, commitments };
    },
  ),
  get_friends_and_debts: tool(
    "Read all friend splits, IOUs, money lent to friends, and money borrowed/owed with remaining amounts and notes.",
    z.object({ personName: z.string().optional() }),
    async (args, { stores }) => {
      const fin = stores.getFinanceSnapshot();
      const personQuery = String(args.personName ?? '').trim().toLowerCase();
      const activeDebts = (fin.debtRecords ?? []).filter(
        (d) => !d.deletedAt && (!personQuery || d.personName.toLowerCase().includes(personQuery))
      );
      const groups: FriendLedgerGroup[] = calculateFriendLedgerGroups(activeDebts);
      return {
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
      };
    },
  ),
  get_accounts_and_transactions: tool(
    "Read bank/UPI/wallet/card account balances, monthly category budgets, and recent transactions.",
    z.object({ query: z.string().optional(), limit: z.number().int().optional() }),
    async (args, { stores }) => {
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

      return { accounts, transactions };
    },
  ),
  get_habits_tasks_goals_details: tool(
    "Read detailed active/remaining habits with streaks, open tasks, active goals/milestones, and today’s meals, workouts, and supplements.",
    z.object({ domain: z.enum(['habits', 'tasks', 'goals', 'fitness', 'all']).optional() }),
    async (args, { stores }) => {
      const todayIso = getIstIsoDate();
      const domain = String(args.domain ?? 'all');
      const habitState = stores.getHabitsSnapshot();
      const taskState = stores.getTaskSnapshot();
      const fit = stores.getFitnessSnapshot();
      const goalState = stores.getGoalSnapshot?.();

      const doneIds = new Set(
        habitState.completions
          .filter((c) => (c.date ?? '').slice(0, 10) === todayIso && isCountableCompletion(c))
          .map((c) => c.habitId)
      );

      const response: Record<string, unknown> = { todayIso };
      if (domain === 'all' || domain === 'habits') {
        response.habits = habitState.habits
          .filter((h) => !h.archived)
          .map((h) => ({ name: h.name, doneToday: doneIds.has(h.id), currentStreak: calculateCurrentStreak(habitState.completions.filter(c => c.habitId === h.id), new Date(todayIso + 'T12:00:00'), h) }));
      }
      if (domain === 'all' || domain === 'tasks') {
        response.openTasks = taskState.tasks
          .filter((t) => t.status !== 'done' && t.status !== 'archived')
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
      return response;
    },
  ),
  log_expense: tool(
    "Log an expense or income transaction in INR.",
    z.object({ title: name, amount: positive, txType: z.enum(['expense', 'income']).optional(), categoryName: z.string().optional() }),
    async (args, { stores, recordUndoableAction }) => {
      const todayIso = getIstIsoDate();
      const fin = stores.getFinanceSnapshot();
      const { amount, title, txType = 'expense' } = args;
      const accounts = fin.accounts.filter(a => !a.archived && !a.deletedAt);
      const defaultAcc = accounts.find(a => a.isDefault) ?? accounts[0];
      const catHint = args.categoryName?.toLowerCase();
      const categories = fin.categories.filter(c => !c.deletedAt && !c.archived && (c.type === txType || c.type === 'both'));
      const matchedCat =
        categories.find(c => catHint && c.name.toLowerCase().includes(catHint)) ?? categories[0];

      if (!defaultAcc || !matchedCat) throw new Error('An account and category are required');
      const created = await fin.createTransaction({
        title,
        amount,
        type: txType,
        accountId: defaultAcc.id,
        categoryId: matchedCat.id,
        date: todayIso,
      });
      recordUndoableAction(`${txType === 'income' ? '+' : '-'}₹${Math.round(amount)} · ${title}`, 'finance', async () => {
        await stores.getFinanceSnapshot().deleteTransaction(created.id);
      });
      return { ok: true, id: created.id, title, amount, txType };
    },
  ),
  complete_habit: tool(
    "Mark an active habit as completed for today by habit name.",
    z.object({ habitName: name }),
    async (args, { stores, recordUndoableAction }) => {
      const todayIso = getIstIsoDate();
      const habitState = stores.getHabitsSnapshot();
      const query = String(args.habitName ?? '').trim().toLowerCase();
      const match = habitState.habits.find((h) => !h.archived && h.name.toLowerCase().includes(query));
      if (!match) {
        return { ok: false, error: `No habit matching "${query}"` };
      }
      const done = () => stores.getHabitsSnapshot().completions.some(c =>
        c.habitId === match.id && c.date === todayIso && isCountableCompletion(c));
      if (done()) return { ok: true, alreadyCompleted: true };
      await habitState.toggleHabit(match.id, todayIso);
      recordUndoableAction(`Habit done: ${match.name}`, 'habit', async () => {
        if (done()) await stores.getHabitsSnapshot().toggleHabit(match.id, todayIso);
      });
      return { ok: true, habitName: match.name };
    },
  ),
  complete_task: tool(
    "Mark an open task as completed by task title.",
    z.object({ taskTitle: name }),
    async (args, { stores, recordUndoableAction }) => {
      const taskState = stores.getTaskSnapshot();
      const query = String(args.taskTitle ?? '').trim().toLowerCase();
      const match = taskState.tasks.find((t) => t.status !== 'done' && t.status !== 'archived' && t.title.toLowerCase().includes(query));
      if (!match || !taskState.toggleTask) {
        return { ok: false, error: `No open task matching "${query}"` };
      }
      await taskState.toggleTask(match.id);
      recordUndoableAction(`Task done: ${match.title}`, 'task', async () => {
        const state = stores.getTaskSnapshot();
        if (state.tasks.find(t => t.id === match.id)?.status === 'done') await state.toggleTask?.(match.id);
      });
      return { ok: true, title: match.title };
    },
  ),
  add_friend_debt_entry: tool(
    "Record money lent to a friend or borrowed from a friend.",
    z.object({ personName: name, amount: positive, direction: z.enum(['lent', 'borrowed']), title: name.optional() }),
    async (args, { stores, recordUndoableAction }) => {
      const todayIso = getIstIsoDate();
      const fin = stores.getFinanceSnapshot();
      const { personName, amount, direction } = args;
      const title = String(args.title ?? `${direction === 'lent' ? 'Lent to' : 'Borrowed from'} ${personName}`).trim();
      if (!fin.createDebtRecord || !fin.deleteDebtRecord) {
        return { ok: false, error: 'Invalid friend debt entry' };
      }
      const created = await fin.createDebtRecord({ personName, title, direction, principalAmount: amount, date: todayIso });
      recordUndoableAction(
        `${personName}: ${direction === 'lent' ? 'owes you' : 'you owe'} ₹${Math.round(amount)}`,
        'finance',
        async () => {
          await stores.getFinanceSnapshot().deleteDebtRecord?.(created.id);
        }
      );
      return { ok: true, id: created.id, personName, amount, direction };
    },
  ),
  log_water: tool(
    "Add water intake in milliliters for today.",
    z.object({ ml: positive }),
    async (args, { stores, recordUndoableAction }) => {
      const todayIso = getIstIsoDate();
      const { ml } = args;
      await stores.getFitnessSnapshot().addWater(ml, todayIso);
      recordUndoableAction(`+${Math.round(ml)} ml water`, 'fitness', async () => {
        await stores.getFitnessSnapshot().addWater(-ml, todayIso);
      });
      return { ok: true, ml };
    },
  ),
  log_meal: tool(
    "Log a meal with estimated calories and protein.",
    z.object({ name, calories: z.number().nonnegative(), proteinG: z.number().nonnegative().optional(), mealType: z.enum(['breakfast', 'lunch', 'dinner', 'snack']).optional() }),
    async (args, { stores, recordUndoableAction }) => {
      const todayIso = getIstIsoDate();
      const { name, calories, proteinG = 0, mealType = 'snack' } = args;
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
      return { ok: true, id: created.id, name, calories };
    },
  ),
  log_workout: tool(
    "Log a workout session.",
    z.object({ title: name, durationMinutes: positive, workoutType: z.enum(['push', 'pull', 'legs', 'upper', 'lower', 'full_body', 'cardio', 'mobility', 'sports', 'strength']).optional() }),
    async (args, { stores, recordUndoableAction }) => {
      const todayIso = getIstIsoDate();
      const { title, durationMinutes, workoutType = 'strength' } = args;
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
      return { ok: true, id: created.id, title, durationMinutes };
    },
  ),
  create_task: tool(
    "Create a new task or reminder.",
    z.object({ title: name, priority: z.enum(['low', 'medium', 'high']).optional(), dueDate: z.iso.date().optional() }),
    async (args, { stores, recordUndoableAction }) => {
      const { title, priority = 'medium', dueDate } = args;
      const created = await stores.getTaskSnapshot().createTask({ title, priority, due_date: dueDate });
      recordUndoableAction(`Task: ${title}`, 'task', async () => {
        await stores.getTaskSnapshot().deleteTask(created.id);
      });
      return { ok: true, id: created.id, title };
    },
  ),
};

export const HABITFLOW_LIVE_TOOLS = [{
  functionDeclarations: Object.entries(catalog).map(([name, { description, parameters }]) => ({
    name, description, parameters,
  })),
}];

const FINANCE_READ_TOOLS = new Set([
  'get_credit_cards_and_bills',
  'get_friends_and_debts',
  'get_accounts_and_transactions',
]);

const FINANCE_WRITE_TOOLS = new Set([
  'log_expense',
  'log_income',
  'log_friend_debt',
]);

export async function executeGeminiLiveToolCall(context: ToolContext): Promise<GeminiLiveFunctionResponse> {
  const { id, name, args } = context.call;
  try {
    if (!Object.prototype.hasOwnProperty.call(catalog, name)) throw new Error(`Unknown tool: ${name}`);

    const isFinanceTool = FINANCE_READ_TOOLS.has(name) || FINANCE_WRITE_TOOLS.has(name);
    if (isFinanceTool && context.stores.getFinancePrivacyState) {
      const access = checkAiFinanceAccess(context.stores.getFinancePrivacyState());
      if (!access.allowed) {
        return {
          id,
          name,
          response: { ok: false, blocked: true, reason: access.reason, error: access.message },
        };
      }
    }

    if (FINANCE_WRITE_TOOLS.has(name) && context.stores.requestFinanceWriteConfirmation) {
      const finance = context.stores.getFinanceSnapshot();
      const proposal: AiFinanceWriteProposal = {
        id,
        kind: name === 'log_friend_debt' ? 'manage_debt' : 'create_transaction',
        summary: `${name}: ${JSON.stringify(args)}`,
        payload: args,
        ...(name === 'log_expense' || name === 'log_income'
          ? {
              transactionPreview: {
                title: String(args.title ?? ''),
                amount: Number(args.amount ?? 0),
                type: name === 'log_income' ? 'income' : 'expense',
                date: typeof args.date === 'string' ? args.date : getIstIsoDate(),
              },
            }
          : {}),
      };
      const decision = evaluateAiFinanceWrite({
        proposal,
        rules: finance.categorizationRules ?? [],
        existingTransactions: finance.transactions,
      });
      if (decision.executionMode === 'requires_confirmation') {
        const approved = await context.stores.requestFinanceWriteConfirmation(proposal);
        if (!approved) {
          return {
            id,
            name,
            response: {
              ok: false,
              requiresConfirmation: true,
              canceled: true,
              error: 'User declined this financial change.',
            },
          };
        }
      }
    }

    const result = await catalog[name as keyof typeof catalog].execute(context);

    // Strip financial section from get_daily_summary if finance privacy blocks AI access
    if (name === 'get_daily_summary' && context.stores.getFinancePrivacyState) {
      const access = checkAiFinanceAccess(context.stores.getFinancePrivacyState());
      if (!access.allowed && result.response && typeof result.response === 'object') {
        const copy = { ...result.response };
        delete copy.finance;
        copy.financeAccess = { allowed: false, reason: access.reason };
        return { ...result, response: copy };
      }
    }

    if (isFinanceTool || name === 'get_daily_summary') {
      return { ...result, response: sanitizeFinanceContextForAi(result.response) };
    }
    return result;
  } catch (err) {
    return { id, name, response: { ok: false, error: err instanceof Error ? err.message : 'Tool failed' } };
  }
}
