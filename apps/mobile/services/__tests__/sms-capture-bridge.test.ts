import { describe, expect, it } from 'vitest';
import type {
  FinanceAccount,
  FinanceCategory,
  FinanceTransaction,
  KeyValueStorageAdapter,
} from '@habitflow/core';
import {
  clearPendingCapturedEvents,
  getPendingCapturedEvents,
  isNativeSmsCaptureAvailable,
  isNotificationListenerEnabled,
  openNotificationListenerSettings,
  readBankSmsInbox,
} from '../../native-modules/android-sms-capture';
import {
  MAX_SEEN_CAPTURE_KEYS,
  SMS_CAPTURE_SEEN_KEYS_STORAGE_KEY,
  computeCaptureDedupKey,
  ingestRawCaptureMessages,
  markCaptureKeysCommitted,
  readSeenCaptureKeys,
  splitManualCaptureText,
  type RawCaptureMessage,
} from '../sms-capture-bridge';

function createMemoryKv(): KeyValueStorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function makeCategory(id: string, name: string, slug: string, order: number): FinanceCategory {
  return {
    id, userId: 'u1', name, slug, type: 'expense', icon: 'tag', color: '#3b82f6',
    monthlyBudgetLimit: 8000, subcategories: [], order, isSystem: true, archived: false,
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  };
}

function makeAccount(
  id: string, name: string, type: FinanceAccount['type'], isDefault: boolean, creditLimit?: number
): FinanceAccount {
  return {
    id, userId: 'u1', name, type, balance: isDefault ? 25000 : 0, creditLimit, currency: 'INR',
    color: '#3b82f6', icon: 'wallet', isDefault, archived: false,
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  };
}

const SAMPLE_CATEGORIES: FinanceCategory[] = [
  makeCategory('cat-food', 'Food & Dining', 'food-dining', 1),
  makeCategory('cat-grocery', 'Groceries', 'groceries-household', 2),
  makeCategory('cat-shopping', 'Shopping', 'shopping-personal-care', 3),
];

const SAMPLE_ACCOUNTS: FinanceAccount[] = [
  makeAccount('acc-upi', 'HDFC UPI', 'upi', true),
  makeAccount('acc-cc', 'ICICI Coral Card', 'credit_card', false, 100000),
];

describe('sms-capture-bridge', () => {
  it('parses HDFC, ICICI, SBI bank SMS and GPay/PhonePe UPI notifications into needsReview drafts', async () => {
    const kv = createMemoryKv();
    const messages: RawCaptureMessage[] = [
      {
        id: 'hdfc-1',
        source: 'sms',
        sender: 'VM-HDFCBK',
        body: 'Rs. 450.00 debited from A/c XX1234 on 12-03-2026 to Zomato via UPI Ref 607112345678. Avl Bal Rs. 18,200.00',
      },
      {
        id: 'icici-1',
        source: 'sms',
        sender: 'VM-ICICIB',
        body: 'INR 2,499.00 spent using ICICI Bank Credit Card XX4321 at Amazon on 14-03-2026. Avl Limit INR 75,000.',
      },
      {
        id: 'sbi-1',
        source: 'sms',
        sender: 'VM-SBIUPI',
        body: 'Dear UPI user A/C X9012 debited by 320.50 on date 15Mar26 trf to Blinkit Refno 409876543210.',
      },
      {
        id: 'gpay-1',
        source: 'notification',
        packageName: 'com.google.android.apps.nbu.paisa.user',
        title: 'Google Pay',
        body: 'Paid ₹180 to Swiggy via UPI Ref 501234567890',
        receivedAtMs: new Date(2026, 2, 16, 13, 30, 0).getTime(),
      },
      {
        id: 'phonepe-1',
        source: 'notification',
        packageName: 'com.phonepe.app',
        title: 'PhonePe',
        body: 'Sent ₹640 to Starbucks on 17-03-2026 via UPI Ref 509876543211',
      },
    ];

    const result = await ingestRawCaptureMessages({
      messages,
      kv,
      categories: SAMPLE_CATEGORIES,
      accounts: SAMPLE_ACCOUNTS,
    });

    expect(result.totalScanned).toBe(5);
    expect(result.skippedOtpOrNoiseCount).toBe(0);
    expect(result.duplicateCount).toBe(0);
    expect(result.drafts).toHaveLength(5);

    const [hdfc, icici, sbi, gpay, phonepe] = result.drafts;

    expect(hdfc.amount).toBe(450);
    expect(hdfc.date).toBe('2026-03-12');
    expect(hdfc.categoryId).toBe('cat-food');
    expect(hdfc.paymentMethodType).toBe('upi');
    expect(hdfc.referenceId).toBe('607112345678');
    expect(hdfc.needsReview).toBe(true);

    expect(icici.amount).toBe(2499);
    expect(icici.date).toBe('2026-03-14');
    expect(icici.paymentMethodType).toBe('credit_card');
    expect(icici.accountId).toBe('acc-cc');
    expect(icici.categoryId).toBe('cat-shopping');

    expect(sbi.amount).toBe(320.5);
    expect(sbi.date).toBe('2026-03-15');
    expect(sbi.categoryId).toBe('cat-grocery');
    expect(sbi.paymentMethodType).toBe('upi');

    expect(gpay.amount).toBe(180);
    expect(gpay.date).toBe('2026-03-16');
    expect(gpay.title.toLowerCase()).toContain('swiggy');
    expect(gpay.source).toBe('notification');

    expect(phonepe.amount).toBe(640);
    expect(phonepe.date).toBe('2026-03-17');
    expect(phonepe.title.toLowerCase()).toContain('starbucks');
  });

  it('rejects OTPs, failed transactions, and non-financial noise', async () => {
    const kv = createMemoryKv();
    const messages: RawCaptureMessage[] = [
      {
        source: 'sms',
        sender: 'VM-HDFCBK',
        body: '482910 is your OTP for HDFC Bank login. Do not share this one time password with anyone.',
      },
      {
        source: 'sms',
        sender: 'VM-ICICIB',
        body: 'Your UPI payment of Rs. 500 to Swiggy has failed and was declined by bank.',
      },
      {
        source: 'notification',
        packageName: 'com.phonepe.app',
        title: 'PhonePe Offers',
        body: 'Win exciting cashback rewards on your next recharge!',
      },
      {
        source: 'sms',
        sender: 'VM-HDFCBK',
        body: 'Rs. 275 debited from A/c XX1234 on 18-03-2026 to Swiggy via UPI Ref 701122334455',
      },
    ];

    const result = await ingestRawCaptureMessages({
      messages,
      kv,
      categories: SAMPLE_CATEGORIES,
      accounts: SAMPLE_ACCOUNTS,
    });

    expect(result.drafts).toHaveLength(1);
    expect(result.skippedOtpOrNoiseCount).toBe(3);
    expect(result.drafts[0].amount).toBe(275);
  });

  it('computes deterministic dedup keys and prevents duplicates across repeated inbox scans', async () => {
    const kv = createMemoryKv();
    const keyA = computeCaptureDedupKey({
      amount: 450,
      date: '2026-03-12',
      merchant: 'Zomato India!',
    });
    const keyB = computeCaptureDedupKey({
      amount: 450.0,
      date: '2026-03-12',
      merchant: '  zomato   india  ',
    });
    expect(keyA).toBe(keyB);

    const scanMessages: RawCaptureMessage[] = [
      {
        source: 'sms',
        body: 'Rs. 450 debited from A/c XX1234 on 12-03-2026 to Zomato via UPI Ref 607112345678',
      },
      // Duplicate inside the same scan batch
      {
        source: 'notification',
        title: 'Google Pay',
        body: 'Paid ₹450 to Zomato on 12-03-2026 via UPI Ref 607112345678',
      },
    ];

    const firstScan = await ingestRawCaptureMessages({
      messages: scanMessages,
      kv,
      categories: SAMPLE_CATEGORIES,
      accounts: SAMPLE_ACCOUNTS,
    });

    expect(firstScan.drafts).toHaveLength(1);
    expect(firstScan.duplicateCount).toBe(1);

    // Commit the imported draft hash
    await markCaptureKeysCommitted(
      firstScan.drafts.map((d) => d.dedupKey),
      kv
    );

    // Repeated 30-day inbox scan with the exact same messages produces 0 drafts
    const secondScan = await ingestRawCaptureMessages({
      messages: scanMessages,
      kv,
      categories: SAMPLE_CATEGORIES,
      accounts: SAMPLE_ACCOUNTS,
    });

    expect(secondScan.drafts).toHaveLength(0);
    expect(secondScan.duplicateCount).toBe(2);
  });

  it('skips messages that match already-saved FinanceTransactions', async () => {
    const kv = createMemoryKv();
    const existing: FinanceTransaction[] = [
      {
        id: 'tx-existing-1',
        userId: 'u1',
        title: 'Zomato',
        amount: 450,
        type: 'expense',
        categoryId: 'cat-food',
        accountId: 'acc-upi',
        date: '2026-03-12',
        monthKey: '2026-03',
        tags: ['sms-import', 'ref:607112345678'],
        isRecurring: false,
        createdAt: '2026-03-12T10:00:00Z',
        updatedAt: '2026-03-12T10:00:00Z',
      },
    ];

    const result = await ingestRawCaptureMessages({
      messages: [
        {
          source: 'sms',
          body: 'Rs. 450 debited from A/c XX1234 on 12-03-2026 to Zomato via UPI Ref 607112345678',
        },
      ],
      kv,
      existingTransactions: existing,
      categories: SAMPLE_CATEGORIES,
      accounts: SAMPLE_ACCOUNTS,
    });

    expect(result.drafts).toHaveLength(0);
    expect(result.duplicateCount).toBe(1);
  });

  it('enforces a bounded ring of the last 1,000 committed capture keys in KV storage', async () => {
    const kv = createMemoryKv();
    const batch1 = Array.from({ length: 700 }, (_, i) => `cap_key_${i}`);
    const batch2 = Array.from({ length: 500 }, (_, i) => `cap_key_${700 + i}`);

    await markCaptureKeysCommitted(batch1, kv);
    const afterBatch2 = await markCaptureKeysCommitted(batch2, kv);

    expect(afterBatch2).toHaveLength(MAX_SEEN_CAPTURE_KEYS);
    expect(afterBatch2[0]).toBe('cap_key_200');
    expect(afterBatch2[MAX_SEEN_CAPTURE_KEYS - 1]).toBe('cap_key_1199');

    const persisted = await readSeenCaptureKeys(kv);
    expect(persisted).toHaveLength(1000);
    expect(await kv.getItem(SMS_CAPTURE_SEEN_KEYS_STORAGE_KEY)).toBeTruthy();
  });

  it('splits manual pasted text cleanly and provides safe native module fallbacks in Vitest', async () => {
    const chunks = splitManualCaptureText(
      'Paid ₹250 to Swiggy on 19-03-2026\n\nRs. 999 spent at Amazon on 19-03-2026'
    );
    expect(chunks).toHaveLength(2);
    expect(chunks[0].source).toBe('manual');

    expect(isNativeSmsCaptureAvailable()).toBe(false);
    expect(isNotificationListenerEnabled()).toBe(false);
    expect(openNotificationListenerSettings()).toBe(false);
    expect(await readBankSmsInbox(Date.now() - 86_400_000)).toEqual([]);
    expect(await getPendingCapturedEvents()).toEqual([]);
    await expect(clearPendingCapturedEvents()).resolves.toBeUndefined();
  });
});
