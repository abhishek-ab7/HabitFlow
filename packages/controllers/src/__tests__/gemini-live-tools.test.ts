import type { WebSocketLike } from '@habitflow/ai-contracts';
import { LiveCoachSession } from '../hooks/live-coach-session';
import { describe, expect, it, vi } from 'vitest';
import type { CreditCardStatement, DebtRecord, FinanceAccount, FinanceRecurringBill } from '@habitflow/core';
import { executeGeminiLiveToolCall, type LiveDomainStoresAdapter } from '../hooks/gemini-live-tools';

function createMockStores(): LiveDomainStoresAdapter {
  const sliceAccount: FinanceAccount = {
    id: 'cc-slice',
    userId: 'u1',
    name: 'Slice Credit Card',
    type: 'credit_card',
    balance: -4250,
    currency: 'INR',
    creditLimit: 50000,
    billingDay: 20,
    dueDay: 5,
    color: '#8b5cf6',
    icon: '💳',
    isDefault: false,
    archived: false,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const sliceStmt: CreditCardStatement = {
    id: 'cc-slice_2026-11',
    userId: 'u1',
    accountId: 'cc-slice',
    cycleKey: '2026-11',
    periodStart: '2026-10-21',
    periodEnd: '2026-11-20',
    dueDate: '2026-12-05',
    calculatedAmount: 4250,
    manualAdjustment: 0,
    totalDue: 4250,
    carriedForwardAmount: 0,
    paidAmount: 0,
    remainingDue: 4250,
    status: 'billed',
    createdAt: '2026-11-21T00:00:00.000Z',
    updatedAt: '2026-11-21T00:00:00.000Z',
  };

  const wifiBill: FinanceRecurringBill = {
    id: 'bill-1',
    userId: 'u1',
    name: 'Airtel Wifi',
    amount: 999,
    cadence: 'monthly',
    dueDayOfMonth: 5,
    categoryId: 'cat-1',
    autoLog: false,
    isActive: true,
    color: '#ef4444',
    icon: '📶',
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  };

  const friendDebt: DebtRecord = {
    id: 'debt-1',
    userId: 'u1',
    personName: 'Rahul',
    title: 'Dinner split',
    direction: 'lent',
    principalAmount: 600,
    totalRepaidAmount: 100,
    remainingAmount: 500,
    startDate: '2026-11-25',
    repaymentSchedule: 'lump_sum',
    status: 'active',
    color: '#8b5cf6',
    createdAt: '2026-11-25T00:00:00.000Z',
    updatedAt: '2026-11-25T00:00:00.000Z',
  };

  return {
    getHabitsSnapshot: () => ({
      habits: [{ id: 'h-1', name: 'Meditate', archived: false, userId: 'u1', category: 'health', targetDaysPerWeek: 7, createdAt: '2026-01-01', order: 0 }],
      completions: [],
      toggleHabit: vi.fn(async () => undefined),
    }),
    getFinanceSnapshot: () => ({
      accounts: [sliceAccount],
      categories: [{ id: 'cat-1', name: 'Utilities', type: 'expense', userId: 'u1', slug: 'utilities', icon: '', color: '', monthlyBudgetLimit: 0, subcategories: [], order: 0, isSystem: false, archived: false, createdAt: '', updatedAt: '' }],
      transactions: [
        {
          id: 'tx-slice-1',
          userId: 'u1',
          title: 'Slice Spend',
          amount: 4250,
          type: 'expense',
          categoryId: 'cat-1',
          accountId: 'cc-slice',
          date: '2026-11-10',
          monthKey: '2026-11',
          tags: [],
          isRecurring: false,
          createdAt: '2026-11-10T00:00:00.000Z',
          updatedAt: '2026-11-10T00:00:00.000Z',
        },
      ],
      creditCardStatements: [sliceStmt],
      recurringBills: [wifiBill],
      emiTrackers: [],
      sipPlans: [],
      commitments: [],
      debtRecords: [friendDebt],
      createTransaction: vi.fn(async () => ({ id: 'tx-1' })),
      deleteTransaction: vi.fn(async () => undefined),
      createDebtRecord: vi.fn(async () => ({ id: 'debt-new' })),
      deleteDebtRecord: vi.fn(async () => undefined),
    }),
    getFitnessSnapshot: () => ({
      dailyLogs: [{ date: '2026-12-03', waterMl: 2000, steps: 4500 }],
      mealLogs: [],
      workoutSessions: [],
      supplementInventory: [],
      addWater: vi.fn(async () => undefined),
      logMeal: vi.fn(async () => ({ id: 'meal-1' })),
      deleteMealLog: vi.fn(async () => undefined),
      logWorkout: vi.fn(async () => ({ id: 'wo-1' })),
      deleteWorkout: vi.fn(async () => undefined),
    }),
    getTaskSnapshot: () => ({
      tasks: [{ id: 't-1', title: 'Pay Slice bill', status: 'todo', priority: 'high' }],
      createTask: vi.fn(async () => ({ id: 't-2' })),
      toggleTask: vi.fn(async () => undefined),
      deleteTask: vi.fn(async () => undefined),
    }),
    getGoalSnapshot: () => ({
      goals: [{ id: 'g-1', title: 'Emergency Fund', status: 'active', deadline: '2026-12-31' }],
      milestones: [],
    }),
  };
}

describe('gemini-live-tools (full app read + action access)', () => {
  it('returns exact Slice credit card bill amount and recurring bills via get_credit_cards_and_bills', async () => {
    const res = await executeGeminiLiveToolCall({
      call: { id: 'c1', name: 'get_credit_cards_and_bills', args: { query: 'slice' } },
      stores: createMockStores(),
      recordUndoableAction: vi.fn(),
    });

    const data = res.response as {
      creditCards: Array<{ name: string; billedDueAmountInr: number; nextDueDate: string }>;
    };
    expect(data.creditCards).toHaveLength(1);
    expect(data.creditCards[0].name).toBe('Slice Credit Card');
    expect(data.creditCards[0].billedDueAmountInr).toBe(4250);
    expect(data.creditCards[0].nextDueDate).toBe('2026-12-05');
  });

  it('returns friend ledgers and records friend debts with undo', async () => {
    const stores = createMockStores();
    const recordUndo = vi.fn();

    const readRes = await executeGeminiLiveToolCall({
      call: { id: 'c2', name: 'get_friends_and_debts', args: { personName: 'rahul' } },
      stores,
      recordUndoableAction: recordUndo,
    });
    const readData = readRes.response as {
      friendGroups: Array<{ friendName: string; netBalanceInr: number }>;
    };
    expect(readData.friendGroups[0]).toMatchObject({ friendName: 'Rahul', netBalanceInr: 500 });

    const writeRes = await executeGeminiLiveToolCall({
      call: {
        id: 'c3',
        name: 'add_friend_debt_entry',
        args: { personName: 'Aman', amount: 300, direction: 'lent', title: 'Cab share' },
      },
      stores,
      recordUndoableAction: recordUndo,
    });
    expect(writeRes.response.ok).toBe(true);
    expect(recordUndo).toHaveBeenCalledWith('Aman: owes you ₹300', 'finance', expect.any(Function));
  });

  it('completes tasks and exposes habits/goals/fitness details', async () => {
    const stores = createMockStores();
    const recordUndo = vi.fn();

    const detailsRes = await executeGeminiLiveToolCall({
      call: { id: 'c4', name: 'get_habits_tasks_goals_details', args: { domain: 'all' } },
      stores,
      recordUndoableAction: recordUndo,
    });
    expect((detailsRes.response.habits as Array<{ name: string }>)[0].name).toBe('Meditate');
    expect((detailsRes.response.goals as Array<{ title: string }>)[0].title).toBe('Emergency Fund');

    const taskRes = await executeGeminiLiveToolCall({
      call: { id: 'c5', name: 'complete_task', args: { taskTitle: 'slice' } },
      stores,
      recordUndoableAction: recordUndo,
    });
    expect(taskRes.response).toMatchObject({ ok: true, title: 'Pay Slice bill' });
    expect(recordUndo).toHaveBeenCalledWith('Task done: Pay Slice bill', 'task', expect.any(Function));
  });
});

describe('Live Coach session', () => {
  function socket(): WebSocketLike {
    return { readyState: 1, onopen: null, onmessage: null, onclose: null, onerror: null, send: vi.fn(), close: vi.fn() };
  }

  it('hydrates before connecting, ignores stale sockets and journals a retried write once', async () => {
    const stores = createMockStores();
    const fit = stores.getFitnessSnapshot();
    const addWater = vi.fn(async (_ml: number, _date: string) => {});
    stores.getFitnessSnapshot = () => ({ ...fit, addWater });
    const audioBridge = { startCapture: vi.fn(async () => {}), stopCapture: vi.fn(async () => {}),
      flushPlayback: vi.fn(), playPcmChunk: vi.fn() };
    const first = socket(), second = socket();
    const socketFactory = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
    const createToken = vi.fn();
    const hydrate = vi.fn(async () => {});
    const session = new LiveCoachSession(() => ({
      credentials: { readKey: () => 'local-key', createToken }, socketFactory, stores, audioBridge, hydrate,
    }));
    await session.connect();
    first.onmessage?.({ data: { setupComplete: {} } });
    expect(session.snapshot().status).toBe('listening');
    expect(audioBridge.startCapture).toHaveBeenCalledOnce();
    const call = { id: 'w1', name: 'log_water', args: { ml: 200 } };
    first.onmessage?.({ data: { toolCall: { functionCalls: [call, call] } } });
    await vi.waitFor(() => expect(first.send).toHaveBeenCalled());
    expect(addWater).toHaveBeenCalledTimes(1);
    const [entry] = session.snapshot().actionLog;
    addWater.mockRejectedValueOnce(new Error('Storage busy'));
    await session.undoAction(entry.id);
    expect(session.snapshot().actionLog[0].undone).toBe(false);
    await Promise.all([session.undoAction(entry.id), session.undoAction(entry.id)]);
    expect(session.snapshot().actionLog[0].undone).toBe(true);
    expect(addWater.mock.calls[2]).toEqual([-200, addWater.mock.calls[0][1]]);
    await session.disconnect();
    await session.connect();
    first.onclose?.({ code: 1006 });
    first.onmessage?.({ data: { setupComplete: {} } });
    expect(session.snapshot().status).toBe('connecting');
    second.onmessage?.({ data: { setupComplete: {} } });
    expect(session.snapshot().status).toBe('listening');
    expect(createToken).not.toHaveBeenCalled();
    expect(hydrate).toHaveBeenCalledTimes(2);
    await session.disconnect();
  });

  it('does not open a socket when disconnected while waiting for credentials', async () => {
    let release!: () => void;
    const credentialWait = new Promise<void>(resolve => { release = resolve; });
    const socketFactory = vi.fn(socket);
    const session = new LiveCoachSession(() => ({
      credentials: { readKey: () => null, createToken: async () => {
        await credentialWait;
        return { token: 'short-lived', model: 'm', expiresAt: 'later' };
      } },
      socketFactory, stores: createMockStores(),
    }));
    const connecting = session.connect();
    await session.disconnect();
    release();
    await connecting;
    expect(session.snapshot().status).toBe('idle');
    expect(socketFactory).not.toHaveBeenCalled();
  });
});
