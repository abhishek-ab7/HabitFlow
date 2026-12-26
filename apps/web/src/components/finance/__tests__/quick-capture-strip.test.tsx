import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useFinanceStore } from '@/lib/stores/finance-store';
import { FinancePrivacyProvider } from '../shared/FinancePrivacyContext';
import { QuickCaptureStrip } from '../overview/QuickCaptureStrip';

const MOCK_CATEGORIES = [
  {
    id: 'cat-food',
    userId: 'u1',
    name: 'Food & Dining',
    slug: 'food-dining',
    type: 'expense' as const,
    icon: 'Utensils',
    color: '#f97316',
    monthlyBudgetLimit: 0,
    subcategories: [],
    order: 0,
    isSystem: true,
    archived: false,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'cat-transport',
    userId: 'u1',
    name: 'Transport',
    slug: 'transport-fuel',
    type: 'expense' as const,
    icon: 'Car',
    color: '#3b82f6',
    monthlyBudgetLimit: 0,
    subcategories: [],
    order: 1,
    isSystem: true,
    archived: false,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
];

const MOCK_ACCOUNTS = [
  {
    id: 'acc-upi',
    userId: 'u1',
    name: 'HDFC UPI',
    type: 'upi' as const,
    balance: 10000,
    currency: 'INR',
    color: '#10b981',
    icon: 'Smartphone',
    isDefault: true,
    archived: false,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
];

describe('QuickCaptureStrip', () => {
  const mockAddTransaction = vi.fn().mockResolvedValue({ id: 'tx-new' });

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    useFinanceStore.setState({
      categories: MOCK_CATEGORIES,
      accounts: MOCK_ACCOUNTS,
      transactions: [],
      categorizationRules: [],
      commitments: [],
      addTransaction: mockAddTransaction,
    });
  });

  it('reads clipboard SMS on 1-tap Paste SMS and saves via inline review tray', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        readText: vi
          .fn()
          .mockResolvedValue('Rs. 340 debited from A/c XX1234 paid to Swiggy via UPI Ref 98765432'),
      },
    });

    render(
      <FinancePrivacyProvider>
        <QuickCaptureStrip onOpenBatchScan={vi.fn()} onOpenAddTransaction={vi.fn()} />
      </FinancePrivacyProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Paste SMS/i }));

    await waitFor(() => {
      expect(screen.getByText(/Quick Review \(1\)/i)).toBeInTheDocument();
    });
    expect(screen.getByText('Swiggy')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Save All \(1\)/i }));

    await waitFor(() => {
      expect(mockAddTransaction).toHaveBeenCalledTimes(1);
    });
    expect(mockAddTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Swiggy',
        amount: 340,
        type: 'expense',
      })
    );
  });

  it('falls back to auto-focused paste box when clipboard permission is denied', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        readText: vi.fn().mockRejectedValue(new Error('Permission denied')),
      },
    });

    render(
      <FinancePrivacyProvider>
        <QuickCaptureStrip onOpenBatchScan={vi.fn()} onOpenAddTransaction={vi.fn()} />
      </FinancePrivacyProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Paste SMS/i }));

    const textarea = await screen.findByLabelText(/Paste SMS or bank alert/i);
    fireEvent.paste(textarea, {
      clipboardData: {
        getData: () => 'Paid ₹120 to Uber Auto via UPI Ref 11223344',
      },
    });

    await waitFor(() => {
      expect(screen.getByText(/Quick Review \(1\)/i)).toBeInTheDocument();
    });
  });

  it('parses multiple Hinglish expenses offline and masks amounts in Privacy Mode', async () => {
    window.localStorage.setItem('habitflow:finance-private-mode', '1');

    render(
      <FinancePrivacyProvider>
        <QuickCaptureStrip onOpenBatchScan={vi.fn()} onOpenAddTransaction={vi.fn()} />
      </FinancePrivacyProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Offline AI \/ Voice/i }));

    const input = await screen.findByLabelText(/Offline natural language expense input/i);
    fireEvent.change(input, { target: { value: 'chai 20, auto 60' } });
    fireEvent.click(screen.getByRole('button', { name: /^Parse$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Quick Review \(2\)/i)).toBeInTheDocument();
    });
    expect(screen.getByText('Parsed Offline')).toBeInTheDocument();
    expect(screen.queryByText(/₹20/)).not.toBeInTheDocument();
    expect(screen.getAllByText('₹••••').length).toBeGreaterThanOrEqual(2);
  });
});
