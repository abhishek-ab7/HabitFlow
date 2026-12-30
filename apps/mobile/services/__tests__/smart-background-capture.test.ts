import { describe, expect, it, vi } from 'vitest';
import type {
  FinanceAccount,
  FinanceCategorizationRule,
  FinanceCategory,
  FinanceTransaction,
  KeyValueStorageAdapter,
} from '@habitflow/core';
import { createMemoryDatabaseAdapter } from '@habitflow/storage';
import { processSmartBackgroundCapture, readPendingPayments, resolvePendingPayment } from '../sms-capture-bridge';
import type { AlertNotificationsAdapter } from '../alert-notifications';

function createMemoryKv(): KeyValueStorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: async (k) => store.get(k) ?? null,
    setItem: async (k, v) => {
      store.set(k, v);
    },
    removeItem: async (k) => {
      store.delete(k);
    },
  };
}

describe('Smart background capture & private review queue', () => {
  it('auto-records approved rules, deduplicates SMS+UPI, queues unfamiliar/over-limit items, and sends discreet notifications', async () => {
    const db = createMemoryDatabaseAdapter();
    const kv = createMemoryKv();
    const userId = 'user-1';
    const now = '2026-12-22T09:00:00.000Z';

    await db.getTable<FinanceAccount>('financeAccounts').add({
      id: 'acc-bank',
      userId,
      name: 'HDFC Bank',
      type: 'bank',
      balance: 50_000,
      currency: 'INR',
      color: '#10b981',
      icon: 'Landmark',
      isDefault: true,
      archived: false,
      createdAt: now,
      updatedAt: now,
    });

    await db.getTable<FinanceCategory>('financeCategories').add({
      id: 'cat-groc',
      userId,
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
      createdAt: now,
      updatedAt: now,
    });

    await db.getTable<FinanceCategorizationRule>('financeCategorizationRules').add({
      id: 'rule-dmart',
      userId,
      matchPattern: 'd-mart',
      cleanMerchantName: 'D-Mart',
      categoryId: 'cat-groc',
      accountId: 'acc-bank',
      autoApprove: true,
      maxAutoAmount: 2_000,
      trustedMerchant: true,
      approvedAt: now,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    const scheduled: Array<{ title: string; body: string }> = [];
    const notificationsImpl: AlertNotificationsAdapter = {
      setNotificationChannelAsync: vi.fn(async () => {}),
      scheduleNotificationAsync: vi.fn(async (req) => {
        scheduled.push({ title: req.content.title, body: req.content.body });
        return 'notif-1';
      }),
    };

    const result = await processSmartBackgroundCapture({
      db,
      kv,
      userId,
      notificationsImpl,
      messages: [
        // 1. Approved D-Mart ₹450 via SMS -> auto-recorded
        {
          id: 'm1', sender: 'AX-HDFCBK-S',
          source: 'sms',
          body: 'Rs. 450 debited from A/c XX1234 at D-Mart on 22-12-2026. Ref 1122334455',
        },
        // 2. Duplicate UPI notification for the exact same ₹450 D-Mart payment -> skipped
        {
          id: 'm2',
          source: 'notification',
          body: 'Paid Rs. 450 to D-Mart via UPI on 22-12-2026. Ref 1122334455',
        },
        // 3. Unfamiliar merchant ₹25,000 -> queued for private review
        {
          id: 'm3',
          source: 'notification',
          body: 'Rs. 25000 debited for payment to Apex Jewellers on 22-12-2026',
        },
      ],
    });

    expect(result.autoRecordedCount).toBe(1);
    expect(result.queuedForReviewCount).toBe(1);
    expect(result.duplicateCount).toBe(1);
    expect(result.discreetNotificationSent).toBe(true);

    const savedTxs = await db.getTable<FinanceTransaction>('financeTransactions').getActive(userId);
    expect(savedTxs).toHaveLength(1);
    expect(savedTxs.find((t) => t.amount === 450)?.needsReview).toBe(false);
    const account = () => db.getTable<FinanceAccount>('financeAccounts').get('acc-bank');
    expect((await account())?.balance).toBe(49550);
    expect(await readPendingPayments(kv, 'other-user')).toEqual([]);
    const [draft] = await readPendingPayments(kv, userId);
    expect(draft.amount).toBe(25000);
    expect(draft).not.toHaveProperty('rawText');
    await Promise.all([1,2].map(() => resolvePendingPayment(db, kv, userId, draft.id, true)));
    expect((await account())?.balance).toBe(24550);
    expect(await readPendingPayments(kv, userId)).toEqual([]);

    const personal = { id: 'private', source: 'sms' as const, sender: '+919999999999',
      body: 'Rs. 470 debited from A/c XX1234 at D-Mart on 22-12-2026. Ref 1122334466' };
    const retry = () => processSmartBackgroundCapture({ db, userId, kv, messages: [personal] });
    expect((await retry()).queuedForReviewCount).toBe(1);
    const [untrusted] = await readPendingPayments(kv, userId);
    await resolvePendingPayment(db, kv, userId, untrusted.id, false);
    expect((await retry()).duplicateCount).toBe(1);
    expect(await readPendingPayments(kv, userId)).toEqual([]);
    expect((await account())?.balance).toBe(24550);

    // Discreet notification must NEVER leak merchant name or rupee amount
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0].title + ' ' + scheduled[0].body).not.toContain('Apex');
    expect(scheduled[0].title + ' ' + scheduled[0].body).not.toContain('25000');
    expect(scheduled[0].title + ' ' + scheduled[0].body).not.toContain('25,000');
  });
});
