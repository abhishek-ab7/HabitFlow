import { describe, expect, it, vi } from 'vitest';
import type { FinanceAccount, FinanceCategory } from '@habitflow/core';

vi.mock('react-native', () => ({
  Pressable: 'Pressable',
  StyleSheet: { create: <T extends Record<string, unknown>>(s: T) => s },
  Text: 'Text',
  TextInput: 'TextInput',
  View: 'View',
}));

vi.mock('expo-clipboard', () => ({
  getStringAsync: vi.fn(async () => ''),
}));

vi.mock('expo-haptics', () => ({
  selectionAsync: vi.fn(async () => undefined),
  notificationAsync: vi.fn(async () => undefined),
  NotificationFeedbackType: { Success: 'success' },
}));

vi.mock('lucide-react-native', () => ({
  AlertTriangle: 'AlertTriangle',
  Check: 'Check',
  ClipboardPaste: 'ClipboardPaste',
  Cpu: 'Cpu',
  Plus: 'Plus',
  ScanLine: 'ScanLine',
  Sparkles: 'Sparkles',
  X: 'X',
}));

vi.mock('@habitflow/controllers', () => ({
  useFinanceStore: vi.fn(),
  usePlatform: vi.fn(),
}));

vi.mock('../../../theme/ThemeProvider', () => ({
  useAppTheme: vi.fn(),
}));

vi.mock('../../ui', () => ({
  Button: 'Button',
}));

vi.mock('../shared/FinancePrivacyContext', () => ({
  FinanceAmount: 'FinanceAmount',
}));

import { parseQuickCaptureText } from '../QuickCaptureStrip';

const CATEGORIES: FinanceCategory[] = [
  {
    id: 'cat-transport',
    userId: 'u1',
    name: 'Transport & Fuel',
    slug: 'transport-fuel',
    type: 'expense',
    icon: 'car',
    color: '#3b82f6',
    monthlyBudgetLimit: 5000,
    subcategories: [],
    order: 1,
    isSystem: true,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'cat-food',
    userId: 'u1',
    name: 'Food & Dining',
    slug: 'food-dining',
    type: 'expense',
    icon: 'utensils',
    color: '#f59e0b',
    monthlyBudgetLimit: 8000,
    subcategories: [],
    order: 2,
    isSystem: true,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

const ACCOUNTS: FinanceAccount[] = [
  {
    id: 'acc-upi',
    userId: 'u1',
    name: 'HDFC UPI',
    type: 'upi',
    balance: 20000,
    currency: 'INR',
    color: '#3b82f6',
    icon: 'smartphone',
    isDefault: true,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

describe('QuickCaptureStrip parseQuickCaptureText', () => {
  it('keeps distinct same-day equal-amount offline items such as "auto 50, metro 50"', () => {
    const items = parseQuickCaptureText({
      rawText: 'auto 50, metro 50',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
      rules: [],
      existingTransactions: [],
      commitments: [],
      preferredSource: 'SMS',
    });

    expect(items).toHaveLength(2);
    expect(items[0].title).toBe('Auto');
    expect(items[0].amount).toBe(50);
    expect(items[0].categorySlug).toBe('transport-fuel');
    expect(items[1].title).toBe('Metro');
    expect(items[1].amount).toBe(50);
    expect(items[1].categorySlug).toBe('transport-fuel');
  });

  it('deduplicates offline matches against SMS-parsed entries without dropping distinct items', () => {
    const items = parseQuickCaptureText({
      rawText:
        'Rs. 450.00 debited from A/c XX1234 on 26-12-2026 to Zomato via UPI Ref 607112345678\nauto 50, metro 50',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
      rules: [],
      existingTransactions: [],
      commitments: [],
      preferredSource: 'SMS',
    });

    expect(items).toHaveLength(3);
    expect(items[0].sourceLabel).toBe('SMS');
    expect(items[0].amount).toBe(450);
    expect(items[1].title).toBe('Auto');
    expect(items[1].amount).toBe(50);
    expect(items[2].title).toBe('Metro');
    expect(items[2].amount).toBe(50);
  });
});
