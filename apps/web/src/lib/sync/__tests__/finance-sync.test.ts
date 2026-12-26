import 'fake-indexeddb/auto';
import { describe, test, expect, beforeEach, vi } from 'vitest';
import { db } from '@/lib/db';
import { FinanceSyncEngine } from '../engines/finance-sync';
import { useFinanceStore } from '@/lib/stores/finance-store';

// Store hydration can request a debounced background sync. Each test drives the
// finance synchronizer explicitly so that a timer cannot reseed the next fixture.
vi.mock('../sync-engine', () => ({
  getSyncEngine: () => ({ triggerFinanceSync: vi.fn() }),
}));

// Mock Supabase Client
const mockUpsert = vi.fn().mockResolvedValue({ error: null });
const mockDelete = vi.fn().mockReturnValue({
  eq: vi.fn().mockReturnValue({
    eq: vi.fn().mockResolvedValue({ error: null }),
  }),
});
const mockSelect = vi.fn().mockReturnValue({
  eq: vi.fn().mockResolvedValue({ data: [], error: null }),
});
const customTableHandlers: Record<string, any> = {};

vi.mock('@/lib/supabase/client', () => ({
  getSupabaseClient: vi.fn(() => ({
    from: vi.fn((table: string) => {
      if (customTableHandlers[table]) {
        return customTableHandlers[table];
      }
      return {
        upsert: mockUpsert,
        delete: mockDelete,
        select: mockSelect,
      };
    }),
    channel: vi.fn().mockReturnValue({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn(),
    }),
    removeChannel: vi.fn(),
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session: { user: { id: 'real-user-123' } } },
      }),
      onAuthStateChange: vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  })),
}));

// Mock mediator
vi.mock('@/lib/stores/mediator', () => ({
  CrossDomainActionMediator: {
    onFinanceEvent: vi.fn().mockResolvedValue(undefined),
    dispatch: vi.fn().mockResolvedValue(undefined),
  },
}));

describe('FinanceSyncEngine — Push, Pull, Deletions & Auto-Migration', () => {
  const userId = 'real-user-123';

  beforeEach(async () => {
    vi.clearAllMocks();
    for (const key of Object.keys(customTableHandlers)) {
      delete customTableHandlers[key];
    }
    await db.financeCategories.clear();
    await db.financeAccounts.clear();
    await db.financeTransactions.clear();
    await db.financeBudgets.clear();
    await db.monthlyCommitments.clear();
    await db.debtRecords.clear();
    await db.debtInstallments.clear();
    await db.emiTrackers.clear();
    if (db.creditCardStatements) await db.creditCardStatements.clear();
    if (db.financeSipPlans) await db.financeSipPlans.clear();
    if (db.financeRecurringBills) await db.financeRecurringBills.clear();
    if (db.financeCategorizationRules) await db.financeCategorizationRules.clear();
    if (db.financeNetWorthSnapshots) await db.financeNetWorthSnapshots.clear();
  });

  test('1. Pushes dirty transactions to Supabase and marks isDirty: false in Dexie', async () => {
    const syncer = new FinanceSyncEngine();
    const now = new Date().toISOString();

    await db.financeTransactions.add({
      id: 'tx-1',
      userId,
      title: 'Grocery Run',
      amount: 1200,
      type: 'expense',
      categoryId: 'cat-1',
      accountId: 'acc-1',
      date: '2026-11-19',
      monthKey: '2026-11',
      tags: [],
      isRecurring: false,
      isDirty: true,
      generationCounter: 1,
      createdAt: now,
      updatedAt: now,
    });

    const result = await syncer.sync(userId);
    expect(result.status).toBe('success');
    expect(result.pushed).toBeGreaterThanOrEqual(1);
    expect(mockUpsert).toHaveBeenCalled();

    const localTx = await db.financeTransactions.get('tx-1');
    expect(localTx?.isDirty).toBe(false);
  });

  test('2. Unsynced transactions without explicit isDirty: false are also pushed', async () => {
    const syncer = new FinanceSyncEngine();
    const now = new Date().toISOString();

    // Simulating transaction created without explicit isDirty flag
    await db.financeTransactions.add({
      id: 'tx-legacy',
      userId,
      title: 'Coffee with Friends',
      amount: 250,
      type: 'expense',
      categoryId: 'cat-1',
      accountId: 'acc-1',
      date: '2026-11-19',
      monthKey: '2026-11',
      tags: [],
      isRecurring: false,
      createdAt: now,
      updatedAt: now,
    });

    const result = await syncer.sync(userId);
    expect(result.status).toBe('success');
    expect(result.pushed).toBeGreaterThanOrEqual(1);

    const localTx = await db.financeTransactions.get('tx-legacy');
    expect(localTx?.isDirty).toBe(false);
  });

  test('3. Soft-deleted transactions are removed from Supabase and deleted from Dexie', async () => {
    const syncer = new FinanceSyncEngine();
    const now = new Date().toISOString();

    await db.financeTransactions.add({
      id: 'tx-del-1',
      userId,
      title: 'Cancelled order',
      amount: 800,
      type: 'expense',
      categoryId: 'cat-1',
      accountId: 'acc-1',
      date: '2026-11-19',
      monthKey: '2026-11',
      tags: [],
      isRecurring: false,
      deletedAt: now,
      isDirty: true,
      createdAt: now,
      updatedAt: now,
    });

    const result = await syncer.sync(userId);
    expect(result.status).toBe('success');
    expect(mockDelete).toHaveBeenCalled();

    const localTx = await db.financeTransactions.get('tx-del-1');
    expect(localTx).toBeUndefined();
  });

  test('4. Auto-migrates stranded local-demo-user records when real user logs in', async () => {
    const now = new Date().toISOString();

    // Stranded transaction created before auth was ready
    await db.financeTransactions.add({
      id: 'tx-stranded',
      userId: 'local-demo-user',
      title: 'Mother allowance offset',
      amount: 3000,
      type: 'expense',
      categoryId: 'cat-1',
      accountId: 'acc-1',
      date: '2026-11-19',
      monthKey: '2026-11',
      tags: [],
      isRecurring: false,
      createdAt: now,
      updatedAt: now,
    });

    // Loading finance data with authenticated user triggers auto-migration
    await useFinanceStore.getState().loadFinanceData(userId);

    const migratedTx = await db.financeTransactions.get('tx-stranded');
    expect(migratedTx?.userId).toBe(userId);
    expect(migratedTx?.isDirty).toBe(true);

    const syncer = new FinanceSyncEngine();
    const result = await syncer.sync(userId);
    expect(result.status).toBe('success');
    expect(result.pushed).toBeGreaterThanOrEqual(1);

    const syncedTx = await db.financeTransactions.get('tx-stranded');
    expect(syncedTx?.isDirty).toBe(false);
  });

  const seedDirtyCoreFinanceData = async (now: string) => {
    await db.financeAccounts.add({
      id: 'acc-1', userId, name: 'HDFC Bank', type: 'bank', balance: 15000,
      currency: 'INR', color: '#10b981', icon: 'Landmark', isDefault: true,
      archived: false, isDirty: true, createdAt: now, updatedAt: now,
    });
    await db.monthlyCommitments.add({
      id: 'comm-1', userId, title: "Mother's Support", recipientName: 'Mom', relationship: 'Family',
      monthlyTargetAmount: 3000, dueDayOfMonth: 5, category: 'family_support',
      autoRolloverOverpayment: true, icon: 'HeartHandshake', color: '#ec4899',
      isActive: true, isDirty: true, createdAt: now, updatedAt: now,
    });
    await db.debtRecords.add({
      id: 'debt-1', userId, personName: 'Rahul', direction: 'lent', title: 'Dinner bill split',
      principalAmount: 2000, totalRepaidAmount: 500, remainingAmount: 1500,
      startDate: '2026-11-01', repaymentSchedule: 'monthly_partial', status: 'active',
      color: '#f59e0b', isDirty: true, createdAt: now, updatedAt: now,
    });
    await db.debtInstallments.add({
      id: 'inst-1', userId, debtId: 'debt-1', amount: 500, date: '2026-11-15',
      monthKey: '2026-11', paymentMethod: 'upi', balanceAfterPayment: 1500,
      isDirty: true, createdAt: now, updatedAt: now,
    });
    await db.emiTrackers.add({
      id: 'emi-1', userId, loanName: 'MacBook EMI', lenderName: 'Apple HDFC',
      principalAmount: 120000, interestRateAnnual: 0, emiAmount: 10000, tenureMonths: 12,
      paidMonths: 2, startDate: '2026-09-01', billingDayOfMonth: 5, categoryId: 'cat-1',
      autoCreateTaskReminder: true, status: 'active', isDirty: true, createdAt: now, updatedAt: now,
    });
    await db.financeBudgets.add({
      id: 'bgt-1', userId, monthKey: '2026-11', totalBudget: 60000,
      expectedIncome: 90000, currency: 'INR', isDirty: true, createdAt: now, updatedAt: now,
    });
  };

  test('5. Pushes dirty accounts, commitments, debts, emis, and budgets cleanly', async () => {
    const syncer = new FinanceSyncEngine();
    await seedDirtyCoreFinanceData(new Date().toISOString());

    const result = await syncer.sync(userId);
    expect(result.status).toBe('success');
    expect(result.pushed).toBe(6);
    expect((await db.financeAccounts.get('acc-1'))?.isDirty).toBe(false);
    expect((await db.monthlyCommitments.get('comm-1'))?.isDirty).toBe(false);
  });

  test('6. Handles partial remote failure gracefully without crashing', async () => {
    mockUpsert.mockResolvedValueOnce({ error: { message: 'Database connection failed', code: '500' } });
    const syncer = new FinanceSyncEngine();
    const now = new Date().toISOString();

    await db.financeCategories.add({
      id: 'cat-err',
      userId,
      name: 'Err Cat',
      slug: 'err-cat',
      type: 'expense',
      icon: 'Tag',
      color: '#f00',
      monthlyBudgetLimit: 100,
      subcategories: [],
      order: 0,
      isSystem: false,
      archived: false,
      isDirty: true,
      createdAt: now,
      updatedAt: now,
    });

    const result = await syncer.sync(userId);
    expect(result.status).toBe('partial_failure');
    // The failed item remains dirty for next retry
    const cat = await db.financeCategories.get('cat-err');
    expect(cat?.isDirty).toBe(true);
  });

  test('7. Automatically adopts stranded demo records directly inside sync() without store pre-load', async () => {
    const syncer = new FinanceSyncEngine();
    const now = new Date().toISOString();

    await db.financeTransactions.add({
      id: 'tx-orphan-auto',
      userId: 'local-demo-user',
      title: 'Phone purchase before login',
      amount: 45000,
      type: 'expense',
      categoryId: 'cat-1',
      accountId: 'acc-1',
      date: '2026-11-19',
      monthKey: '2026-11',
      tags: [],
      isRecurring: false,
      isDirty: true,
      createdAt: now,
      updatedAt: now,
    });

    const result = await syncer.sync(userId);
    expect(result.status).toBe('success');
    expect(result.pushed).toBeGreaterThanOrEqual(1);

    const tx = await db.financeTransactions.get('tx-orphan-auto');
    expect(tx?.userId).toBe(userId);
    expect(tx?.isDirty).toBe(false);
  });

  test('8. Recovers from foreign key violation (code 23503) by retrying with unlinked references', async () => {
    // First call fails with 23503 (e.g. linked commitment does not exist on remote)
    mockUpsert
      .mockResolvedValueOnce({ error: { message: 'violates foreign key constraint', code: '23503' } })
      .mockResolvedValueOnce({ error: null });

    const syncer = new FinanceSyncEngine();
    const now = new Date().toISOString();

    await db.financeTransactions.add({
      id: 'tx-fk-fail',
      userId,
      title: 'Monthly Rent via Commitment',
      amount: 15000,
      type: 'expense',
      categoryId: 'cat-1',
      accountId: 'acc-1',
      date: '2026-11-19',
      monthKey: '2026-11',
      tags: [],
      isRecurring: false,
      linkedCommitmentId: 'comm-missing-remote',
      isDirty: true,
      createdAt: now,
      updatedAt: now,
    });

    const result = await syncer.sync(userId);
    expect(result.status).toBe('success');
    expect(result.pushed).toBe(1);

    const tx = await db.financeTransactions.get('tx-fk-fail');
    expect(tx?.isDirty).toBe(false);
  });

  test('9. Deduplicates budgets by [userId+monthKey] when remote budget has different ID', async () => {
    const now = new Date().toISOString();
    // Local budget created with local UUID
    await db.financeBudgets.add({
      id: 'bgt-local-uuid',
      userId,
      monthKey: '2026-11',
      totalBudget: 40000,
      expectedIncome: 60000,
      currency: 'INR',
      isDirty: false,
      generationCounter: 1,
      createdAt: now,
      updatedAt: now,
    });

    // Remote returns budget for same month with remote UUID
    customTableHandlers['finance_budgets'] = {
      upsert: mockUpsert,
      delete: mockDelete,
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({
          data: [
            {
              id: 'bgt-remote-uuid',
              user_id: userId,
              month_key: '2026-11',
              total_budget: 55000,
              expected_income: 70000,
              currency: 'INR',
              generation_counter: 2,
              updated_at: new Date(Date.now() + 10000).toISOString(),
            },
          ],
          error: null,
        }),
      }),
    };

    const syncer = new FinanceSyncEngine();
    const result = await syncer.sync(userId);
    expect(result.status).toBe('success');
    expect(result.pulled).toBeGreaterThanOrEqual(1);

    // Old local UUID must be deleted, new remote UUID must exist
    const oldLocal = await db.financeBudgets.get('bgt-local-uuid');
    expect(oldLocal).toBeUndefined();
    const newRemote = await db.financeBudgets.get('bgt-remote-uuid');
    expect(newRemote).toBeDefined();
    expect(newRemote?.totalBudget).toBe(55000);
  });

  const seedDuplicateCategoriesAndAccounts = async (isolatedUserId: string, now: string) => {
    await db.financeCategories.bulkPut([
      {
        id: 'cat-dup-1', userId: isolatedUserId, name: 'Food & Dining', slug: 'food-dining',
        type: 'expense', color: '#f97316', icon: 'Utensils', monthlyBudgetLimit: 0,
        subcategories: [], isSystem: true, archived: false, order: 1, createdAt: now, updatedAt: now,
      },
      {
        id: 'cat-dup-2', userId: isolatedUserId, name: 'Food & Dining', slug: 'food-dining',
        type: 'expense', color: '#f97316', icon: 'Utensils', monthlyBudgetLimit: 5000,
        subcategories: [], isSystem: true, archived: false, order: 1, createdAt: now, updatedAt: now,
      },
    ]);
    await db.financeAccounts.bulkPut([
      {
        id: 'acc-dup-1', userId: isolatedUserId, name: 'Cash', type: 'cash', balance: 0,
        currency: 'INR', color: '#f59e0b', icon: 'Banknote', isDefault: false, archived: false, createdAt: now, updatedAt: now,
      },
      {
        id: 'acc-dup-2', userId: isolatedUserId, name: 'Cash', type: 'cash', balance: 1500,
        currency: 'INR', color: '#f59e0b', icon: 'Banknote', isDefault: false, archived: false, createdAt: now, updatedAt: now,
      },
    ]);
    await db.financeTransactions.add({
      id: 'tx-dup-test', userId: isolatedUserId, title: 'Snacks', amount: 150, type: 'expense',
      accountId: 'acc-dup-1', categoryId: 'cat-dup-2', date: '2026-11-19', monthKey: '2026-11',
      tags: [], isRecurring: false, createdAt: now, updatedAt: now,
    });
  };

  test('10. Deduplicates local categories by slug and accounts by (name, type), remapping transaction references', async () => {
    const { deduplicateFinanceRecordsInDexie } = await import('../engines/finance-sync');
    const isolatedUserId = 'user-test-dedup-isolated-slug';
    await seedDuplicateCategoriesAndAccounts(isolatedUserId, new Date().toISOString());

    await deduplicateFinanceRecordsInDexie(isolatedUserId);

    const remainingCats = await db.financeCategories.where('userId').equals(isolatedUserId).toArray();
    expect(remainingCats.length).toBe(1);
    expect(remainingCats[0].id).toBe('cat-dup-2');

    const remainingAccs = await db.financeAccounts.where('userId').equals(isolatedUserId).toArray();
    expect(remainingAccs.length).toBe(1);
    expect(remainingAccs[0].id).toBe('acc-dup-2');
    expect(remainingAccs[0].balance).toBe(1500);

    const tx = await db.financeTransactions.get('tx-dup-test');
    expect(tx?.accountId).toBe('acc-dup-2');
    expect(tx?.categoryId).toBe('cat-dup-2');
  });

  test('11. Pushes dirty credit card statements and marks isDirty: false in Dexie', async () => {
    const syncer = new FinanceSyncEngine();
    const now = new Date().toISOString();

    await db.creditCardStatements.add({
      id: 'stmt-1',
      userId,
      accountId: 'acc-card-1',
      cycleKey: '2026-11',
      periodStart: '2026-10-22',
      periodEnd: '2026-11-21',
      dueDate: '2026-12-05',
      calculatedAmount: 22000,
      manualAdjustment: 0,
      totalDue: 22000,
      carriedForwardAmount: 0,
      paidAmount: 0,
      remainingDue: 22000,
      status: 'billed',
      isDirty: true,
      generationCounter: 1,
      createdAt: now,
      updatedAt: now,
    });

    const result = await syncer.sync(userId);
    expect(result.status).toBe('success');
    expect(result.pushed).toBeGreaterThanOrEqual(1);

    const localStmt = await db.creditCardStatements.get('stmt-1');
    expect(localStmt?.isDirty).toBe(false);
  });

  test('12. Gracefully falls back when finance_accounts has missing billing_day column (PGRST204)', async () => {
    const syncer = new FinanceSyncEngine();
    const now = new Date().toISOString();

    let attempts = 0;
    customTableHandlers['finance_accounts'] = {
      upsert: vi.fn(async (payload: any) => {
        attempts++;
        if (payload.billing_day !== undefined) {
          return {
            error: {
              code: 'PGRST204',
              message: "Could not find the 'billing_day' column of 'finance_accounts' in the schema cache",
            },
          };
        }
        return { error: null };
      }),
      delete: mockDelete,
      select: mockSelect,
    };

    await db.financeAccounts.add({
      id: 'acc-slice-1',
      userId,
      name: 'Slice Card',
      type: 'credit_card',
      balance: -22000,
      creditLimit: 100000,
      billingDay: 21,
      dueDay: 5,
      currency: 'INR',
      color: '#6366f1',
      icon: 'CreditCard',
      isDefault: false,
      archived: false,
      isDirty: true,
      generationCounter: 1,
      createdAt: now,
      updatedAt: now,
    });

    const result = await syncer.sync(userId);
    expect(result.status).toBe('success');
    expect(attempts).toBe(2); // First failed with PGRST204, second succeeded without billing_day

    const localAcc = await db.financeAccounts.get('acc-slice-1');
    expect(localAcc?.isDirty).toBe(false);
  });

  test('13. Pushes credit_card_statements strictly BEFORE finance_transactions so paid_statement_id FK resolves', async () => {
    const syncer = new FinanceSyncEngine();
    const now = new Date().toISOString();
    const upsertOrder: string[] = [];

    customTableHandlers['credit_card_statements'] = {
      upsert: vi.fn(async () => {
        upsertOrder.push('credit_card_statements');
        return { error: null };
      }),
      delete: mockDelete,
      select: mockSelect,
    };

    customTableHandlers['finance_transactions'] = {
      upsert: vi.fn(async () => {
        upsertOrder.push('finance_transactions');
        return { error: null };
      }),
      delete: mockDelete,
      select: mockSelect,
    };

    await db.creditCardStatements.add({
      id: 'stmt-order-1',
      userId,
      accountId: 'acc-card-1',
      cycleKey: '2026-11',
      periodStart: '2026-10-22',
      periodEnd: '2026-11-21',
      dueDate: '2026-12-05',
      calculatedAmount: 12000,
      manualAdjustment: 0,
      totalDue: 12000,
      carriedForwardAmount: 0,
      paidAmount: 12000,
      remainingDue: 0,
      status: 'paid',
      isDirty: true,
      generationCounter: 1,
      createdAt: now,
      updatedAt: now,
    });

    await db.financeTransactions.add({
      id: 'tx-pay-order-1',
      userId,
      title: 'Credit Card Bill Payment',
      amount: 12000,
      type: 'transfer',
      categoryId: 'cat-1',
      accountId: 'acc-bank-1',
      toAccountId: 'acc-card-1',
      paidStatementId: 'stmt-order-1',
      isCreditCardPayment: true,
      date: '2026-11-25',
      monthKey: '2026-11',
      tags: [],
      isRecurring: false,
      isDirty: true,
      generationCounter: 1,
      createdAt: now,
      updatedAt: now,
    });

    const result = await syncer.sync(userId);
    expect(result.status).toBe('success');
    expect(upsertOrder).toEqual(['credit_card_statements', 'finance_transactions']);
  });

  test('14. Clears paid_statement_id alongside other FKs on 23503 retry fallback', async () => {
    const payloads: any[] = [];
    customTableHandlers['finance_transactions'] = {
      upsert: vi.fn(async (payload: any) => {
        payloads.push(payload);
        if (payloads.length === 1) {
          return { error: { message: 'violates foreign key constraint', code: '23503' } };
        }
        return { error: null };
      }),
      delete: mockDelete,
      select: mockSelect,
    };

    const syncer = new FinanceSyncEngine();
    const now = new Date().toISOString();

    await db.financeTransactions.add({
      id: 'tx-fk-stmt',
      userId,
      title: 'Card Payment FK Missing',
      amount: 5000,
      type: 'transfer',
      categoryId: 'cat-1',
      accountId: 'acc-bank-1',
      toAccountId: 'acc-card-1',
      paidStatementId: 'stmt-missing-remote',
      isCreditCardPayment: true,
      date: '2026-11-25',
      monthKey: '2026-11',
      tags: [],
      isRecurring: false,
      isDirty: true,
      createdAt: now,
      updatedAt: now,
    });

    const result = await syncer.sync(userId);
    expect(result.status).toBe('success');
    expect(payloads.length).toBe(2);
    expect(payloads[0].paid_statement_id).toBe('stmt-missing-remote');
    expect(payloads[1].paid_statement_id).toBeNull();
  });

  const seedStatementDedupeFixtures = async (now: string) => {
    await db.creditCardStatements.add({
      id: 'stmt-local-uuid', userId, accountId: 'acc-card-1', cycleKey: '2026-11',
      periodStart: '2026-10-22', periodEnd: '2026-11-21', dueDate: '2026-12-05',
      calculatedAmount: 10000, manualAdjustment: 0, totalDue: 10000, carriedForwardAmount: 0,
      paidAmount: 0, remainingDue: 10000, status: 'billed', isDirty: false,
      generationCounter: 1, createdAt: now, updatedAt: now,
    });
    await db.financeTransactions.add({
      id: 'tx-linked-local-stmt', userId, title: 'Partial Payment', amount: 4000,
      type: 'transfer', categoryId: 'cat-1', accountId: 'acc-bank-1', toAccountId: 'acc-card-1',
      paidStatementId: 'stmt-local-uuid', isCreditCardPayment: true, date: '2026-11-25',
      monthKey: '2026-11', tags: [], isRecurring: false, isDirty: false, createdAt: now, updatedAt: now,
    });
    customTableHandlers['credit_card_statements'] = {
      upsert: mockUpsert,
      delete: mockDelete,
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({
          data: [{
            id: 'stmt-remote-uuid', user_id: userId, account_id: 'acc-card-1', cycle_key: '2026-11',
            period_start: '2026-10-22', period_end: '2026-11-21', due_date: '2026-12-05',
            calculated_amount: 10000, manual_adjustment: 0, total_due: 10000, carried_forward_amount: 0,
            paid_amount: 4000, remaining_due: 6000, status: 'partial', generation_counter: 2,
            updated_at: new Date(Date.now() + 10000).toISOString(),
          }],
          error: null,
        }),
      }),
    };
  };

  test('15. Deduplicates credit_card_statements by [accountId+cycleKey] on remote pull and remaps paidStatementId', async () => {
    await seedStatementDedupeFixtures(new Date().toISOString());

    const syncer = new FinanceSyncEngine();
    const result = await syncer.sync(userId);
    expect(result.status).toBe('success');

    expect(await db.creditCardStatements.get('stmt-local-uuid')).toBeUndefined();
    const canonicalStmt = await db.creditCardStatements.get('stmt-remote-uuid');
    expect(canonicalStmt).toBeDefined();
    expect(canonicalStmt?.paidAmount).toBe(4000);

    const remappedTx = await db.financeTransactions.get('tx-linked-local-stmt');
    expect(remappedTx?.paidStatementId).toBe('stmt-remote-uuid');
  });

  const seedDexieDedupeCardAndStatements = async (now: string) => {
    await db.financeAccounts.bulkPut([
      {
        id: 'cc-dup-1', userId, name: 'Slice Card', type: 'credit_card', balance: 0,
        currency: 'INR', color: '#6366f1', icon: 'CreditCard', isDefault: false, archived: false, createdAt: now, updatedAt: now,
      },
      {
        id: 'cc-dup-2', userId, name: 'Slice Card', type: 'credit_card', balance: -15000,
        currency: 'INR', color: '#6366f1', icon: 'CreditCard', isDefault: false, archived: false, createdAt: now, updatedAt: now,
      },
    ]);
    await db.creditCardStatements.bulkPut([
      {
        id: 'stmt-dup-nov-on-1', userId, accountId: 'cc-dup-1', cycleKey: '2026-11',
        periodStart: '2026-10-22', periodEnd: '2026-11-21', dueDate: '2026-12-05',
        calculatedAmount: 15000, manualAdjustment: 0, totalDue: 15000, carriedForwardAmount: 0,
        paidAmount: 0, remainingDue: 15000, status: 'billed', createdAt: now, updatedAt: now,
      },
      {
        id: 'stmt-dup-oct-on-1', userId, accountId: 'cc-dup-1', cycleKey: '2026-10',
        periodStart: '2026-09-22', periodEnd: '2026-10-21', dueDate: '2026-11-05',
        calculatedAmount: 5000, manualAdjustment: 0, totalDue: 5000, carriedForwardAmount: 0,
        paidAmount: 5000, remainingDue: 0, status: 'paid', createdAt: now, updatedAt: now,
      },
      {
        id: 'stmt-best-nov-on-2', userId, accountId: 'cc-dup-2', cycleKey: '2026-11',
        periodStart: '2026-10-22', periodEnd: '2026-11-21', dueDate: '2026-12-05',
        calculatedAmount: 15000, manualAdjustment: 0, totalDue: 15000, carriedForwardAmount: 0,
        paidAmount: 0, remainingDue: 15000, status: 'billed', createdAt: now, updatedAt: now,
      },
    ]);
    await db.financeTransactions.add({
      id: 'tx-bill-pay-dup', userId, title: 'Slice Bill Pay', amount: 15000, type: 'transfer',
      categoryId: 'cat-1', accountId: 'acc-bank-1', toAccountId: 'cc-dup-1',
      paidStatementId: 'stmt-dup-nov-on-1', isCreditCardPayment: true, date: '2026-11-25',
      monthKey: '2026-11', tags: [], isRecurring: false, createdAt: now, updatedAt: now,
    });
  };

  test('16. deduplicateFinanceRecordsInDexie remaps incoming toAccountId transfers and creditCardStatements', async () => {
    const { deduplicateFinanceRecordsInDexie } = await import('../engines/finance-sync');
    await seedDexieDedupeCardAndStatements(new Date().toISOString());

    await deduplicateFinanceRecordsInDexie(userId);

    const remainingAccs = await db.financeAccounts.where('userId').equals(userId).toArray();
    expect(remainingAccs.length).toBe(1);
    expect(remainingAccs[0].id).toBe('cc-dup-2');

    const remappedTx = await db.financeTransactions.get('tx-bill-pay-dup');
    expect(remappedTx?.toAccountId).toBe('cc-dup-2');
    expect(remappedTx?.paidStatementId).toBe('stmt-best-nov-on-2');

    const octStmt = await db.creditCardStatements.get('stmt-dup-oct-on-1');
    expect(octStmt?.accountId).toBe('cc-dup-2');
    expect(await db.creditCardStatements.get('stmt-dup-nov-on-1')).toBeUndefined();
  });

  const seedFailingFinanceSyncRows = async (now: string) => {
    await db.financeSipPlans.add({
      id: 'sip-err-1', userId, name: 'Nifty 50', assetClass: 'equity_mf', monthlyAmount: 5000,
      sipDayOfMonth: 10, startDate: '2026-01-01', totalInvested: 50000, currentValue: 55000,
      isActive: true, color: '#10b981', isDirty: true, createdAt: now, updatedAt: now,
    });
    await db.financeRecurringBills.add({
      id: 'bill-err-1', userId, name: 'Wifi', amount: 1000, cadence: 'monthly', dueDayOfMonth: 5,
      categoryId: 'cat-1', autoLog: false, isActive: true, color: '#6366f1', icon: 'Wifi',
      isDirty: true, createdAt: now, updatedAt: now,
    });
    await db.financeCategorizationRules.add({
      id: 'rule-err-1', userId, matchPattern: 'SWIGGY', cleanMerchantName: 'Swiggy',
      categoryId: 'cat-1', defaultTags: [], isActive: true, isDirty: true, createdAt: now, updatedAt: now,
    });
    await db.financeNetWorthSnapshots.add({
      id: 'snap-err-1', userId, monthKey: '2026-11', snapshotDate: '2026-11-20',
      liquidAssets: 50000, investmentAssets: 100000, friendReceivables: 0, totalAssets: 150000,
      creditCardLiabilities: 10000, emiRemainingPrincipal: 0, friendPayables: 0,
      totalLiabilities: 10000, netWorth: 140000, isDirty: true, createdAt: now, updatedAt: now,
    });
  };

  test('19. Propagates hasError = true when syncSips, syncRecurringBills, syncCategorizationRules, or syncNetWorthSnapshots fail', async () => {
    const { syncSips, syncRecurringBills } = await import('../engines/finance/finance-sync-trackers');
    const { syncCategorizationRules, syncNetWorthSnapshots } = await import('../engines/finance/finance-sync-transactions');

    const failingSupabase = {
      from: vi.fn().mockReturnValue({
        upsert: vi.fn().mockResolvedValue({ error: new Error('Postgres error') }),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ data: null, error: new Error('Postgres error') }),
        }),
      }),
    };

    await seedFailingFinanceSyncRows(new Date().toISOString());

    expect((await syncSips(failingSupabase, userId)).hasError).toBe(true);
    expect((await syncRecurringBills(failingSupabase, userId)).hasError).toBe(true);
    expect((await syncCategorizationRules(failingSupabase, userId)).hasError).toBe(true);
    expect((await syncNetWorthSnapshots(failingSupabase, userId)).hasError).toBe(true);
  });

  test('20. FinanceSyncEngine runs syncSips before syncTransactions', async () => {
    const syncer = new FinanceSyncEngine();
    const trackers = await import('../engines/finance/finance-sync-trackers');
    const transactions = await import('../engines/finance/finance-sync-transactions');

    const executionOrder: string[] = [];
    const spySips = vi.spyOn(trackers, 'syncSips').mockImplementation(async () => {
      executionOrder.push('syncSips');
      return { pushed: 0, pulled: 0, hasError: false };
    });
    const spyTxs = vi.spyOn(transactions, 'syncTransactions').mockImplementation(async () => {
      executionOrder.push('syncTransactions');
      return { pushed: 0, pulled: 0, hasError: false };
    });

    await syncer.sync(userId);

    expect(executionOrder.indexOf('syncSips')).toBeGreaterThanOrEqual(0);
    expect(executionOrder.indexOf('syncTransactions')).toBeGreaterThanOrEqual(0);
    expect(executionOrder.indexOf('syncSips')).toBeLessThan(executionOrder.indexOf('syncTransactions'));

    spySips.mockRestore();
    spyTxs.mockRestore();
  });

  test('21. Round-trips linkedGoalId on financeTransactions and clears linked_goal_id on 23503 FK fallback', async () => {
    const payloads: any[] = [];
    customTableHandlers['finance_transactions'] = {
      upsert: vi.fn(async (payload: any) => {
        payloads.push(payload);
        if (payloads.length === 1) {
          return { error: { message: 'violates foreign key constraint', code: '23503' } };
        }
        return { error: null };
      }),
      delete: mockDelete,
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({
          data: [
            {
              id: 'tx-remote-goal',
              user_id: userId,
              title: 'Vacation Fund Deposit',
              amount: 3500,
              type: 'investment',
              category_id: 'cat-1',
              account_id: 'acc-1',
              date: '2026-12-26',
              month_key: '2026-12',
              tags: ['savings-deposit'],
              linked_goal_id: 'goal-vacation-1',
              generation_counter: 1,
              updated_at: new Date(Date.now() + 10000).toISOString(),
            },
          ],
          error: null,
        }),
      }),
    };

    const syncer = new FinanceSyncEngine();
    const now = new Date().toISOString();

    await db.financeTransactions.add({
      id: 'tx-local-goal',
      userId,
      title: 'Emergency Fund Deposit',
      amount: 5000,
      type: 'investment',
      categoryId: 'cat-1',
      accountId: 'acc-1',
      date: '2026-12-26',
      monthKey: '2026-12',
      tags: ['savings-deposit'],
      isRecurring: false,
      linkedGoalId: 'goal-emergency-1',
      isDirty: true,
      createdAt: now,
      updatedAt: now,
    });

    const result = await syncer.sync(userId);
    expect(result.status).toBe('success');
    expect(payloads).toHaveLength(2);
    expect(payloads[0].linked_goal_id).toBe('goal-emergency-1');
    expect(payloads[1].linked_goal_id).toBeNull();

    const pulledTx = await db.financeTransactions.get('tx-remote-goal');
    expect(pulledTx?.linkedGoalId).toBe('goal-vacation-1');
  });
});
