import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetUser, mockResolveKeys, mockFailover } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockResolveKeys: vi.fn(),
  mockFailover: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
  })),
}));

vi.mock('@/lib/ai/gemini-server', () => ({
  DEFAULT_GEMINI_MODEL: 'gemini-2.5-flash',
  resolveGeminiApiKeys: mockResolveKeys,
  runWithGeminiFailover: mockFailover,
}));

import { POST } from '../parse-expense/route';

describe('POST /api/ai/parse-expense (core offline fallback & Tier-1 SMS)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-parse-1' } } });
    mockResolveKeys.mockReturnValue([]);
  });

  it('uses @habitflow/core parseOfflineExpenseText when Gemini keys are missing', async () => {
    const req = new NextRequest(new URL('http://localhost:3000/api/ai/parse-expense'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.9.0.1' },
      body: JSON.stringify({
        rawText: 'chai aur samosa 50rs cash kal',
        categories: [
          { id: 'cat-junk', name: 'Junk Food', slug: 'junk-food' },
          { id: 'cat-food', name: 'Food & Dining', slug: 'food-dining' },
        ],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.source).toBe('deterministic');
    expect(json.data.amount).toBe(50);
    expect(json.data.paymentMethodType).toBe('cash');
    expect(json.data.categorySlug).toBe('junk-food');
  });

  it('preserves Tier-1 bank SMS fast path without calling Gemini', async () => {
    mockResolveKeys.mockReturnValue(['test-key']);
    const req = new NextRequest(new URL('http://localhost:3000/api/ai/parse-expense'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.9.0.2' },
      body: JSON.stringify({
        rawText: 'Rs. 450.00 debited from A/c XX1234 for Swiggy on 20-12-2026 UPI Ref 654321987',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.source).toBe('deterministic');
    expect(json.data.amount).toBe(450);
    expect(json.data.tags).toContain('sms-tier1');
    expect(mockFailover).not.toHaveBeenCalled();
  });

  it('upgrades to Gemini when online and keys exist', async () => {
    mockResolveKeys.mockReturnValue(['test-key']);
    mockFailover.mockResolvedValueOnce({
      text: JSON.stringify({
        title: 'Zepto Groceries',
        amount: 320,
        type: 'expense',
        categorySlug: 'groceries-household',
        subcategory: 'Supermarket',
        paymentMethodType: 'upi',
        date: '2026-12-22',
        suggestedCommitmentKeyword: null,
        tags: ['groceries'],
        confidence: 96,
      }),
    });

    const req = new NextRequest(new URL('http://localhost:3000/api/ai/parse-expense'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.9.0.3' },
      body: JSON.stringify({
        rawText: 'ordered milk and paneer from zepto 320',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.source).toBe('gemini');
    expect(json.data.title).toBe('Zepto Groceries');
    expect(json.data.amount).toBe(320);
  });
});
