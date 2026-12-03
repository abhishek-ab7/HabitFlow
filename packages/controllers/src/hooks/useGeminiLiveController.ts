import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GeminiLiveClient,
  type GeminiLiveAuth,
  type GeminiLiveFunctionCall,
  type GeminiLiveFunctionResponse,
  type GeminiLiveVoice,
} from '@habitflow/ai-contracts';
import { getIstIsoDate, type MealType, type WorkoutType } from '@habitflow/core';
import { useFinanceStore } from '../stores/finance-store';
import { useFitnessStore } from '../stores/fitness-store';
import { useHabitStore } from '../stores/habit-store';
import { useTaskStore } from '../stores/task-store';

export type GeminiLiveStatus = 'idle' | 'connecting' | 'listening' | 'speaking' | 'error';

export interface LiveTranscriptEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

export interface LiveActionLogEntry {
  id: string;
  label: string;
  domain: 'finance' | 'habit' | 'fitness' | 'task';
  undone: boolean;
}

export interface LiveAudioBridge {
  startCapture: (onChunk: (base64Pcm16k: string) => void) => Promise<void>;
  stopCapture: () => Promise<void>;
  playPcmChunk: (base64Pcm24k: string) => void;
  flushPlayback: () => void;
}

export interface LiveDomainStoresAdapter {
  getHabitsSnapshot: () => {
    habits: Array<{ id: string; name: string; archived?: boolean }>;
    completions: Array<{ habitId: string; date?: string; completed?: boolean }>;
    toggleHabit: (habitId: string, date: string) => Promise<void>;
  };
  getFinanceSnapshot: () => {
    accounts: Array<{ id: string; isDefault?: boolean }>;
    categories: Array<{ id: string; name: string; type?: string }>;
    transactions: Array<{ id: string; type?: string; amount?: number; monthKey?: string; date: string; deletedAt?: string | null }>;
    createTransaction: (data: {
      title: string;
      amount: number;
      type: 'expense' | 'income';
      accountId: string;
      categoryId: string;
      date: string;
    }) => Promise<{ id: string }>;
    deleteTransaction: (id: string) => Promise<void>;
  };
  getFitnessSnapshot: () => {
    dailyLogs: Array<{ date: string; waterMl?: number; steps?: number }>;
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
    tasks: Array<{ title: string; status?: string }>;
    createTask: (data: {
      title: string;
      priority: 'low' | 'medium' | 'high';
      due_date?: string;
    }) => Promise<{ id: string }>;
    deleteTask: (id: string) => Promise<void>;
  };
}

const DEFAULT_DOMAIN_STORES: LiveDomainStoresAdapter = {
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
      createTransaction: (data) => s.createTransaction(data),
      deleteTransaction: (id) => s.deleteTransaction(id),
    };
  },
  getFitnessSnapshot: () => {
    const s = useFitnessStore.getState();
    return {
      dailyLogs: s.dailyLogs,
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
      deleteTask: (id) => s.deleteTask(id),
    };
  },
};

export interface UseGeminiLiveControllerOptions {
  resolveAuth: () => Promise<{ auth: GeminiLiveAuth; model?: string }>;
  audioBridge?: LiveAudioBridge | null;
  stores?: LiveDomainStoresAdapter;
  onDataMutated?: () => void;
}

export function useGeminiLiveController(options: UseGeminiLiveControllerOptions) {
  const [status, setStatus] = useState<GeminiLiveStatus>('idle');
  const [voice, setVoice] = useState<GeminiLiveVoice>('Puck');
  const [isMuted, setIsMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<LiveTranscriptEntry[]>([]);
  const [actionLog, setActionLog] = useState<LiveActionLogEntry[]>([]);

  const clientRef = useRef<GeminiLiveClient | null>(null);
  const isMutedRef = useRef(false);
  const undoMapRef = useRef<Map<string, () => Promise<void>>>(new Map());
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const appendTranscript = useCallback((role: 'user' | 'assistant', chunk: string) => {
    const clean = chunk.trim();
    if (!clean) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        return [...prev.slice(0, -1), { ...last, text: `${last.text} ${clean}`.trim() }];
      }
      return [...prev.slice(-24), { id: `${Date.now()}-${Math.random()}`, role, text: clean }];
    });
  }, []);

  const recordUndoableAction = useCallback(
    (
      label: string,
      domain: LiveActionLogEntry['domain'],
      undoFn: () => Promise<void>
    ) => {
      const id = `live-act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      undoMapRef.current.set(id, undoFn);
      setActionLog((prev) => [{ id, label, domain, undone: false }, ...prev.slice(0, 19)]);
      optionsRef.current.onDataMutated?.();
    },
    []
  );

  const executeToolCall = useCallback(
    async (call: GeminiLiveFunctionCall): Promise<GeminiLiveFunctionResponse> => {
      const todayIso = getIstIsoDate();
      const args = call.args ?? {};
      const stores = optionsRef.current.stores ?? DEFAULT_DOMAIN_STORES;

      try {
        if (call.name === 'get_daily_summary') {
          const habitState = stores.getHabitsSnapshot();
          const financeState = stores.getFinanceSnapshot();
          const fitnessState = stores.getFitnessSnapshot();
          const taskState = stores.getTaskSnapshot();

          const activeHabits = habitState.habits.filter((h) => !h.archived);
          const doneIds = new Set(
            habitState.completions
              .filter((c) => (c.date ?? '').slice(0, 10) === todayIso && c.completed)
              .map((c) => c.habitId)
          );
          const monthKey = todayIso.slice(0, 7);
          const monthSpent = financeState.transactions
            .filter((t) => !t.deletedAt && t.type === 'expense' && (t.monthKey || t.date.slice(0, 7)) === monthKey)
            .reduce((sum, t) => sum + Number(t.amount || 0), 0);
          const todayLog = fitnessState.dailyLogs.find((l) => l.date === todayIso);
          const openTasks = taskState.tasks.filter((t) => t.status !== 'done').slice(0, 6);

          return {
            id: call.id,
            name: call.name,
            response: {
              todayIso,
              habitsCompleted: doneIds.size,
              habitsTotal: activeHabits.length,
              remainingHabits: activeHabits.filter((h) => !doneIds.has(h.id)).map((h) => h.name).slice(0, 8),
              monthlyExpenseInr: Math.round(monthSpent),
              waterMlToday: todayLog?.waterMl ?? 0,
              stepsToday: todayLog?.steps ?? 0,
              openTasks: openTasks.map((t) => t.title),
            },
          };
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
          recordUndoableAction(
            `${txType === 'income' ? '+' : '-'}₹${Math.round(amount)} · ${title}`,
            'finance',
            async () => {
              await stores.getFinanceSnapshot().deleteTransaction(created.id);
            }
          );
          return { id: call.id, name: call.name, response: { ok: true, id: created.id, title, amount, txType } };
        }

        if (call.name === 'complete_habit') {
          const habitState = stores.getHabitsSnapshot();
          const query = String(args.habitName ?? '').trim().toLowerCase();
          const match = habitState.habits.find(
            (h) => !h.archived && h.name.toLowerCase().includes(query)
          );
          if (!match) {
            return { id: call.id, name: call.name, response: { ok: false, error: `No habit matching "${query}"` } };
          }
          await habitState.toggleHabit(match.id, todayIso);
          recordUndoableAction(`Habit done: ${match.name}`, 'habit', async () => {
            await stores.getHabitsSnapshot().toggleHabit(match.id, todayIso);
          });
          return { id: call.id, name: call.name, response: { ok: true, habitName: match.name } };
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
          const workoutType = (String(args.workoutType || 'strength') as WorkoutType);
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
    },
    [recordUndoableAction]
  );

  const disconnect = useCallback(async () => {
    clientRef.current?.disconnect();
    clientRef.current = null;
    try {
      optionsRef.current.audioBridge?.flushPlayback();
      await optionsRef.current.audioBridge?.stopCapture();
    } catch {
      // Ignore cleanup errors
    }
    setStatus('idle');
  }, []);

  const connect = useCallback(async () => {
    setError(null);
    setStatus('connecting');
    try {
      const { auth, model } = await optionsRef.current.resolveAuth();
      const client = new GeminiLiveClient({
        onSetupComplete: () => {
          setStatus('listening');
          const bridge = optionsRef.current.audioBridge;
          if (bridge) {
            void bridge
              .startCapture((chunk) => {
                if (!isMutedRef.current) {
                  client.sendAudioChunk(chunk);
                }
              })
              .catch((err) => {
                setError(err instanceof Error ? err.message : 'Microphone access failed');
              });
          }
        },
        onAudioChunk: (chunk) => {
          setStatus('speaking');
          optionsRef.current.audioBridge?.playPcmChunk(chunk);
        },
        onInputTranscript: (text) => appendTranscript('user', text),
        onOutputTranscript: (text) => appendTranscript('assistant', text),
        onInterrupted: () => {
          optionsRef.current.audioBridge?.flushPlayback();
          setStatus('listening');
        },
        onTurnComplete: () => setStatus('listening'),
        onToolCall: (calls) => {
          void Promise.all(calls.map((c) => executeToolCall(c))).then((responses) => {
            client.sendToolResponses(responses);
          });
        },
        onError: (msg) => {
          setError(msg);
          setStatus('error');
        },
        onClose: (code, reason) => {
          void optionsRef.current.audioBridge?.stopCapture().catch(() => undefined);
          if (code !== 1000) {
            setError((prev) => prev ?? (reason || `Gemini Live closed (code ${code})`));
            setStatus('error');
            return;
          }
          setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
        },
      });
      clientRef.current = client;
      client.connect(auth, { voice, model });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect to Gemini Live');
      setStatus('error');
    }
  }, [voice, appendTranscript, executeToolCall]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      isMutedRef.current = !prev;
      return !prev;
    });
  }, []);

  const sendText = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean || !clientRef.current) return;
      appendTranscript('user', clean);
      clientRef.current.sendText(clean);
    },
    [appendTranscript]
  );

  const undoAction = useCallback(async (actionId: string) => {
    const fn = undoMapRef.current.get(actionId);
    if (!fn) return;
    undoMapRef.current.delete(actionId);
    await fn();
    setActionLog((prev) => prev.map((a) => (a.id === actionId ? { ...a, undone: true } : a)));
    optionsRef.current.onDataMutated?.();
  }, []);

  useEffect(() => {
    return () => {
      void disconnect();
    };
  }, [disconnect]);

  return {
    status,
    voice,
    setVoice,
    isMuted,
    error,
    transcripts,
    actionLog,
    connect,
    disconnect,
    toggleMute,
    sendText,
    undoAction,
  };
}
