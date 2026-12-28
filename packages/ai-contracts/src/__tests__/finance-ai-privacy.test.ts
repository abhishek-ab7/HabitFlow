import { describe, expect, it, vi } from 'vitest';
import { executeGeminiLiveToolCall, type LiveDomainStoresAdapter } from '../live-tool-catalog';

function createMockStores(overrides?: Partial<LiveDomainStoresAdapter>): LiveDomainStoresAdapter {
  const createTransaction = vi.fn(async () => ({ id: 'tx-created-1' }));
  return {
    getHabitsSnapshot: () => ({ habits: [], completions: [], toggleHabit: vi.fn(async () => {}) }),
    getFinanceSnapshot: () => ({
      accounts: [
        {
          id: 'acc-1',
          userId: 'u1',
          name: 'HDFC A/c XX4321',
          type: 'bank',
          balance: 25_000,
          currency: 'INR',
          color: '#10b981',
          icon: 'Landmark',
          isDefault: true,
          archived: false,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        },
      ],
      categories: [
        {
          id: 'cat-1',
          userId: 'u1',
          name: 'Groceries',
          slug: 'groceries',
          type: 'expense',
          icon: 'ShoppingBag',
          color: '#10b981',
          monthlyBudgetLimit: 10_000,
          subcategories: [],
          order: 1,
          isSystem: true,
          archived: false,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        },
      ],
      transactions: [
        {
          id: 'tx-1',
          userId: 'u1',
          title: 'Paid to merchant@okaxis',
          amount: 500,
          type: 'expense',
          categoryId: 'cat-1',
          accountId: 'acc-1',
          date: '2026-12-22',
          monthKey: '2026-12',
          notes: 'Imported from SMS/Notification: A/c 123456789012 debited',
          tags: [],
          isRecurring: false,
          createdAt: '2026-12-22T00:00:00Z',
          updatedAt: '2026-12-22T00:00:00Z',
        },
      ],
      categorizationRules: [
        {
          id: 'rule-1',
          userId: 'u1',
          matchPattern: 'd-mart',
          cleanMerchantName: 'D-Mart',
          categoryId: 'cat-1',
          autoApprove: true,
          maxAutoAmount: 2_000,
          approvedAt: '2026-12-01T00:00:00Z',
          isActive: true,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        },
      ],
      createTransaction,
      deleteTransaction: vi.fn(async () => {}),
    }),
    getFitnessSnapshot: () => ({
      dailyLogs: [],
      addWater: vi.fn(async () => {}),
      logMeal: vi.fn(async () => ({ id: 'm1' })),
      deleteMealLog: vi.fn(async () => {}),
      logWorkout: vi.fn(async () => ({ id: 'w1' })),
      deleteWorkout: vi.fn(async () => {}),
    }),
    getTaskSnapshot: () => ({
      tasks: [],
      createTask: vi.fn(async () => ({ id: 't1' })),
      deleteTask: vi.fn(async () => {}),
    }),
    ...overrides,
  };
}

describe('Gemini Live financial AI privacy and write confirmation', () => {
  it('blocks financial read tools when Finance is locked, hidden, or AI opt-in is off', async () => {
    const lockedStores = createMockStores({
      getFinancePrivacyState: () => ({ showFinance: true, isFinanceLocked: true, aiFinanceOptIn: true }),
    });
    const resLocked = await executeGeminiLiveToolCall({
      call: { id: 'c1', name: 'get_accounts_and_transactions', args: {} },
      stores: lockedStores,
      recordUndoableAction: vi.fn(),
    });
    expect(resLocked.response).toMatchObject({ ok: false, blocked: true, reason: 'finance_locked' });

    const noOptInStores = createMockStores({
      getFinancePrivacyState: () => ({ showFinance: true, isFinanceLocked: false, aiFinanceOptIn: false }),
    });
    const resOptIn = await executeGeminiLiveToolCall({
      call: { id: 'c2', name: 'get_accounts_and_transactions', args: {} },
      stores: noOptInStores,
      recordUndoableAction: vi.fn(),
    });
    expect(resOptIn.response).toMatchObject({ ok: false, blocked: true, reason: 'ai_opt_in_required' });
  });

  it('sanitizes sensitive identifiers from financial tool responses when unlocked and opted in', async () => {
    const stores = createMockStores({
      getFinancePrivacyState: () => ({ showFinance: true, isFinanceLocked: false, aiFinanceOptIn: true }),
    });
    const res = await executeGeminiLiveToolCall({
      call: { id: 'c3', name: 'get_accounts_and_transactions', args: {} },
      stores,
      recordUndoableAction: vi.fn(),
    });
    const serialized = JSON.stringify(res.response);
    expect(serialized).not.toContain('XX4321');
    expect(serialized).not.toContain('merchant@okaxis');
    expect(serialized).not.toContain('123456789012');
  });

  it('auto-executes approved rule expenses without prompting, and requires confirmation for unapproved expenses', async () => {
    const confirmMock = vi.fn(async () => false);
    const stores = createMockStores({
      getFinancePrivacyState: () => ({ showFinance: true, isFinanceLocked: false, aiFinanceOptIn: true }),
      requestFinanceWriteConfirmation: confirmMock,
    });

    const autoRes = await executeGeminiLiveToolCall({
      call: { id: 'c4', name: 'log_expense', args: { title: 'D-Mart', amount: 450 } },
      stores,
      recordUndoableAction: vi.fn(),
    });
    expect(autoRes.response.ok).toBe(true);
    expect(confirmMock).not.toHaveBeenCalled();

    const blockedRes = await executeGeminiLiveToolCall({
      call: { id: 'c5', name: 'log_expense', args: { title: 'Unknown Luxury Store', amount: 15_000 } },
      stores,
      recordUndoableAction: vi.fn(),
    });
    expect(confirmMock).toHaveBeenCalledTimes(1);
    expect(blockedRes.response).toMatchObject({ ok: false, requiresConfirmation: true, canceled: true });
  });
});
