import { useCallback, useState } from 'react';
import type { CaptureAction, CaptureGraphResult, CaptureSource } from '@habitflow/ai-contracts';
import {
  getIstIsoDate,
  parseUniversalCapture,
  type MealType,
  type WorkoutType,
} from '@habitflow/core';
import { usePlatform } from '../platform-context';
import { useFinanceStore } from '../stores/finance-store';
import { useFitnessStore } from '../stores/fitness-store';
import { useTaskStore } from '../stores/task-store';

export interface QuickCaptureCommitSummary {
  expensesAdded: number;
  mealsAdded: number;
  workoutsAdded: number;
  bioUpdated: boolean;
  supplementsLogged: number;
  tasksAdded: number;
}

export function useQuickCaptureController() {
  const { api, capabilities, notifier, sensory } = usePlatform();
  const [rawText, setRawText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [actions, setActions] = useState<CaptureAction[]>([]);
  const [reviewNote, setReviewNote] = useState('');
  const [source, setSource] = useState<CaptureSource | null>(null);
  const [summary, setSummary] = useState('');
  const [error, setError] = useState<string | null>(null);

  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const transactions = useFinanceStore((s) => s.transactions);
  const createTransaction = useFinanceStore((s) => s.createTransaction);

  const mealTemplates = useFitnessStore((s) => s.mealTemplates);
  const supplements = useFitnessStore((s) => s.supplementInventory);
  const logMeal = useFitnessStore((s) => s.logMeal);
  const logWorkout = useFitnessStore((s) => s.logWorkout);
  const upsertDailyLog = useFitnessStore((s) => s.upsertDailyLog);
  const addWater = useFitnessStore((s) => s.addWater);
  const addSteps = useFitnessStore((s) => s.addSteps);
  const logSupplementTaken = useFitnessStore((s) => s.logSupplementTaken);

  const createTask = useTaskStore((s) => s.createTask);

  const runOfflineFallback = useCallback(
    (input: string): CaptureGraphResult => {
      const todayIso = getIstIsoDate();
      const parsed = parseUniversalCapture(input, {
        todayIso,
        accounts: accounts.map((a) => ({ id: a.id, name: a.name, type: a.type })),
        categories: categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug, type: c.type })),
        mealTemplates,
        supplements,
      });
      return {
        actions: parsed.actions as unknown as CaptureAction[],
        detectedDate: parsed.detectedDate,
        summary: parsed.summary,
        source: 'deterministic',
        status: 'READY_TO_COMMIT',
        detectedDomains: [],
        overallConfidence: 0.78,
        ambiguities: [],
        duplicateWarnings: [],
      };
    },
    [accounts, categories, mealTemplates, supplements]
  );

  const parseInput = useCallback(
    async (textOverride?: string) => {
      const input = (textOverride ?? rawText).trim();
      if (!input) return null;
      setIsParsing(true);
      setError(null);
      try {
        let result: CaptureGraphResult;
        if (capabilities.isOnline()) {
          try {
            result = await api.universalCapture({
              text: input,
              accounts: accounts.map((a) => ({ id: a.id, name: a.name, type: a.type })),
              categories: categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug, type: c.type })),
              recentTransactions: transactions.slice(0, 20).map((t) => ({
                id: t.id,
                title: t.title,
                amount: t.amount,
                date: t.date,
              })),
            });
            if (!result || !Array.isArray(result.actions)) {
              result = runOfflineFallback(input);
            }
          } catch {
            result = runOfflineFallback(input);
          }
        } else {
          result = runOfflineFallback(input);
        }

        const flagged = new Set([
          ...(result.duplicateWarnings ?? []).map(w => w.actionId),
          ...(result.ambiguities ?? []).map(w => w.actionId),
        ]);
        const hasExpense = result.actions.some(a => a.kind === 'expense');
        const notes = new Set<string>();
        const reviewed = result.actions.map(a => {
          if (a.kind === 'meal' && hasExpense) {
            notes.add('Select a meal only if you ate it.');
            return { ...a, enabled: false };
          }
          if (flagged.has(a.id) || (a.kind === 'expense' && transactions.some(t =>
            !t.deletedAt && t.date === a.date && t.amount === a.amount && t.type === a.txType))) {
            notes.add('Possible duplicates or unclear entries are unchecked. Verify before selecting.');
            return { ...a, enabled: false };
          }
          return a;
        });
        setActions(reviewed);
        setReviewNote([...notes].join(' '));
        setSource(result.source ?? 'deterministic');
        setSummary(typeof result.summary === 'string' ? result.summary : '');
        sensory.trigger('tap');
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not parse capture';
        setError(msg);
        notifier.error(msg);
        return null;
      } finally {
        setIsParsing(false);
      }
    },
    [rawText, capabilities, api, accounts, categories, transactions, runOfflineFallback, sensory, notifier]
  );

  const toggleAction = useCallback((actionId: string) => {
    setActions((prev) => prev.map((a) => (a.id === actionId ? { ...a, enabled: !a.enabled } : a)));
  }, []);

  const commitActions = useCallback(async (): Promise<QuickCaptureCommitSummary> => {
    const enabled = actions.filter((a) => a.enabled);
    const result: QuickCaptureCommitSummary = {
      expensesAdded: 0,
      mealsAdded: 0,
      workoutsAdded: 0,
      bioUpdated: false,
      supplementsLogged: 0,
      tasksAdded: 0,
    };
    if (enabled.length === 0) return result;

    setIsCommitting(true);
    try {
      const defaultAccountId = accounts.find((a) => a.isDefault)?.id ?? accounts[0]?.id ?? '';
      const defaultCategoryId = categories[0]?.id ?? '';

      for (const action of enabled) {
        if (action.kind === 'expense') {
          await createTransaction({
            title: action.title,
            amount: action.amount,
            type: action.txType,
            accountId: action.accountId || defaultAccountId,
            categoryId: action.categoryId || defaultCategoryId,
            date: action.date,
            skipAutoDietBridge: Boolean(action.linkDietMealId),
          });
          result.expensesAdded++;
        } else if (action.kind === 'meal') {
          await logMeal({
            name: action.name,
            calories: action.calories,
            proteinG: action.proteinG,
            carbsG: action.carbsG,
            fatG: action.fatG,
            mealType: (action.mealType as MealType) || 'lunch',
            isJunk: action.isJunk,
            templateId: action.templateId ?? null,
            date: action.date,
            source: 'universal_capture',
          });
          result.mealsAdded++;
        } else if (action.kind === 'workout') {
          await logWorkout({
            title: action.title,
            workoutType: (action.workoutType as WorkoutType) || 'strength',
            durationMinutes: action.durationMinutes,
            estimatedCaloriesBurned: action.estimatedCaloriesBurned,
            date: action.date,
            source: 'universal_capture',
          });
          result.workoutsAdded++;
        } else if (action.kind === 'bio') {
          if (action.waterDeltaMl) await addWater(action.waterDeltaMl, action.date);
          if (action.stepsDelta) await addSteps(action.stepsDelta, action.date);
          await upsertDailyLog(action.date, {
            ...(action.stepsExact !== undefined ? { steps: action.stepsExact } : {}),
            ...(action.sleepHours !== undefined ? { sleepHours: action.sleepHours } : {}),
            ...(action.energyLevel !== undefined ? { energyLevel: action.energyLevel } : {}),
            ...(action.weightKg !== undefined ? { weightKg: action.weightKg } : {}),
            ...(action.waistInches !== undefined ? { waistInches: action.waistInches } : {}),
          });
          result.bioUpdated = true;
        } else if (action.kind === 'supplement' && action.supplementId) {
          await logSupplementTaken(action.supplementId, action.servings, action.date);
          result.supplementsLogged++;
        } else if (action.kind === 'task') {
          await createTask({
            title: action.title,
            priority: action.priority,
            due_date: action.dueDate,
            isUrgent: action.isUrgent,
            estimatedTime: action.estimateMinutes,
            tags: action.domainTag ? [action.domainTag] : [],
          });
          result.tasksAdded++;
        }
      }

      sensory.trigger('success');
      notifier.success(`Saved ${enabled.length} captured item${enabled.length === 1 ? '' : 's'}`);
      setRawText('');
      setActions([]);
      setSummary('');
      return result;
    } finally {
      setIsCommitting(false);
    }
  }, [
    actions, accounts, categories, createTransaction, logMeal, logWorkout,
    addWater, addSteps, upsertDailyLog, logSupplementTaken, createTask, sensory, notifier,
  ]);

  const clear = useCallback(() => {
    setRawText('');
    setActions([]);
    setSummary('');
    setSource(null);
    setError(null);
  }, []);

  return {
    rawText,
    setRawText,
    actions,
    source,
    reviewNote,
    summary,
    isParsing,
    isCommitting,
    error,
    parseInput,
    toggleAction,
    commitActions,
    clear,
  };
}
