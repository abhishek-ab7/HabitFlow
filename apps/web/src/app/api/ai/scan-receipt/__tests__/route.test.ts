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
  DEFAULT_GEMINI_MODEL: 'gemini-4-hydrogen',
  resolveGeminiApiKeys: mockResolveKeys,
  runWithGeminiFailover: mockFailover,
}));

import { POST } from '../route';

describe('POST /api/ai/scan-receipt (24h duplicate detection)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-receipt' } } });
    mockResolveKeys.mockReturnValue(['test-key']);
  });

  it('returns 401 when unauthenticated', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null } });
    const req = new NextRequest(new URL('http://localhost:3000/api/ai/scan-receipt'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.7.0.1' },
      body: JSON.stringify({ images: [{ data: 'ZmFrZQ==', mimeType: 'image/jpeg' }] }),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('attaches duplicateWarning when scanned receipt matches a recentTransaction within 24h', async () => {
    mockFailover.mockResolvedValueOnce({
      text: JSON.stringify({
        items: [
          {
            title: 'Swiggy Order',
            merchantName: 'Swiggy',
            amount: 450,
            type: 'expense',
            date: '2026-11-28',
            categorySlug: 'food-dining',
            paymentMethodType: 'upi',
            confidence: 95,
          },
        ],
      }),
    });

    const req = new NextRequest(new URL('http://localhost:3000/api/ai/scan-receipt'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        images: [{ data: 'ZmFrZQ==', mimeType: 'image/jpeg', fileName: 'bill.jpg' }],
        recentTransactions: [{ id: 'tx_dup_1', title: 'Swiggy', amount: 450, date: '2026-11-28' }],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.items).toHaveLength(1);
    expect(json.items[0]).toMatchObject({
      sourceImageIndex: 0,
      extractionSource: 'gemini',
      isMultiTransactionImage: false,
      confidence: 0.95,
      fileName: 'bill.jpg',
    });
    expect(json.items[0].duplicateWarning).toMatchObject({
      existingTxId: 'tx_dup_1',
      amount: 450,
    });
  });

  it('extracts multi-transaction history rows, normalizes confidence, clamps imageIndex, and skips failed/balance rows', async () => {
    mockFailover.mockResolvedValueOnce({
      text: JSON.stringify({
        items: [
          {
            imageIndex: 0,
            title: 'Zomato',
            merchantName: 'Zomato',
            amount: 340,
            type: 'expense',
            date: '2026-12-20',
            categorySlug: 'food-dining',
            paymentMethodType: 'upi',
            referenceId: 'UTR1001',
            confidence: 0.91,
          },
          {
            imageIndex: 0,
            title: 'Uber Auto',
            merchantName: 'Uber',
            amount: 120,
            type: 'expense',
            date: '2026-12-20',
            categorySlug: 'transport-fuel',
            paymentMethodType: 'upi',
            confidence: 88,
          },
          {
            imageIndex: 0,
            title: 'Payment Failed - Swiggy',
            merchantName: 'Swiggy',
            amount: 499,
            type: 'expense',
            date: '2026-12-20',
            categorySlug: 'food-dining',
            paymentMethodType: 'upi',
          },
          {
            imageIndex: 0,
            title: 'Avl Bal',
            merchantName: 'HDFC',
            amount: 24500,
            type: 'income',
            date: '2026-12-20',
            categorySlug: 'investments-savings',
            paymentMethodType: 'bank',
          },
          {
            imageIndex: 9,
            title: 'Zepto',
            merchantName: 'Zepto',
            amount: 280,
            type: 'expense',
            date: '2026-12-21',
            categorySlug: 'groceries-household',
            paymentMethodType: 'upi',
            confidence: 92,
          },
        ],
      }),
    });

    const req = new NextRequest(new URL('http://localhost:3000/api/ai/scan-receipt'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.7.0.2' },
      body: JSON.stringify({
        images: [
          { data: 'ZmFrZTE=', mimeType: 'image/png', fileName: 'gpay-history.png' },
          { data: 'ZmFrZTI=', mimeType: 'image/jpeg', fileName: 'zepto.jpg' },
        ],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.items).toHaveLength(3);
    expect(json.items[0]).toMatchObject({
      title: 'Zomato',
      sourceImageIndex: 0,
      fileName: 'gpay-history.png',
      confidence: 0.91,
      extractionSource: 'gemini',
      isMultiTransactionImage: true,
    });
    expect(json.items[1]).toMatchObject({
      title: 'Uber Auto',
      sourceImageIndex: 0,
      confidence: 0.88,
      isMultiTransactionImage: true,
    });
    expect(json.items[2]).toMatchObject({
      title: 'Zepto',
      sourceImageIndex: 1,
      fileName: 'zepto.jpg',
      confidence: 0.92,
      isMultiTransactionImage: false,
    });
  });

  it('detects intra-batch duplicates and external UTR duplicates, and caps batch at 30 items', async () => {
    const manyItems = Array.from({ length: 34 }, (_, idx) => ({
      imageIndex: 0,
      title: idx === 1 ? 'Chai Point' : idx === 2 ? 'Chai Point' : `Merchant ${idx}`,
      merchantName: idx === 1 || idx === 2 ? 'Chai Point' : `Merchant ${idx}`,
      amount: idx === 1 || idx === 2 ? 80 : 100 + idx,
      type: 'expense',
      date: '2026-12-22',
      categorySlug: 'food-dining',
      paymentMethodType: 'upi',
      referenceId: idx === 0 ? 'UTR999888' : undefined,
      confidence: 90,
    }));

    mockFailover.mockResolvedValueOnce({
      text: JSON.stringify({ items: manyItems }),
    });

    const req = new NextRequest(new URL('http://localhost:3000/api/ai/scan-receipt'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.7.0.3' },
      body: JSON.stringify({
        images: [{ data: 'ZmFrZQ==', mimeType: 'image/png', fileName: 'stmt.png' }],
        recentTransactions: [
          { id: 'tx_utr_1', title: 'Old Entry Ref UTR999888', amount: 999, date: '2026-12-10' },
        ],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.items).toHaveLength(30);
    expect(json.items[0].duplicateWarning).toMatchObject({ existingTxId: 'tx_utr_1' });
    expect(json.items[1].duplicateWarning).toBeUndefined();
    expect(json.items[2].duplicateWarning).toMatchObject({
      existingTxId: json.items[1].id,
      amount: 80,
    });
  });

  it('returns 400 when attached images have empty base64 or empty data URLs', async () => {
    const req = new NextRequest(new URL('http://localhost:3000/api/ai/scan-receipt'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.7.0.4' },
      body: JSON.stringify({
        images: [
          { data: '', mimeType: 'image/jpeg' },
          { data: 'data:image/png;base64,', mimeType: 'image/png' },
        ],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(mockFailover).not.toHaveBeenCalled();
  });

  it('preserves true rawImages sourceImageIndex when an earlier empty slot is skipped', async () => {
    mockFailover.mockResolvedValueOnce({
      text: JSON.stringify({
        items: [
          {
            imageIndex: 0,
            title: 'Blue Tokai',
            merchantName: 'Blue Tokai',
            amount: 260,
            type: 'expense',
            date: '2026-12-22',
            categorySlug: 'food-dining',
            paymentMethodType: 'upi',
            confidence: 92,
          },
        ],
      }),
    });

    const req = new NextRequest(new URL('http://localhost:3000/api/ai/scan-receipt'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.7.0.5' },
      body: JSON.stringify({
        images: [
          { data: '', mimeType: 'image/jpeg', fileName: 'empty.jpg' },
          { data: 'ZmFrZQ==', mimeType: 'image/png', fileName: 'coffee.png' },
        ],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.items).toHaveLength(1);
    expect(json.items[0]).toMatchObject({
      sourceImageIndex: 1,
      fileName: 'coffee.png',
    });
  });

  it('flags symmetric ±2% duplicate boundary (980 vs existing 1000 and 1020 vs existing 1000)', async () => {
    mockFailover.mockResolvedValueOnce({
      text: JSON.stringify({
        items: [
          {
            imageIndex: 0,
            title: 'Grofers -2%',
            merchantName: 'Grofers',
            amount: 980,
            type: 'expense',
            date: '2026-12-22',
            categorySlug: 'groceries-household',
            paymentMethodType: 'upi',
          },
          {
            imageIndex: 0,
            title: 'Grofers +2%',
            merchantName: 'Grofers',
            amount: 1020,
            type: 'expense',
            date: '2026-12-22',
            categorySlug: 'groceries-household',
            paymentMethodType: 'upi',
          },
        ],
      }),
    });

    const req = new NextRequest(new URL('http://localhost:3000/api/ai/scan-receipt'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.7.0.6' },
      body: JSON.stringify({
        images: [{ data: 'ZmFrZQ==', mimeType: 'image/png', fileName: 'grofers.png' }],
        recentTransactions: [{ id: 'tx_1000', title: 'Grofers', amount: 1000, date: '2026-12-22' }],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.items).toHaveLength(2);
    expect(json.items[0].duplicateWarning).toMatchObject({ existingTxId: 'tx_1000', amount: 1000 });
    expect(json.items[1].duplicateWarning).toMatchObject({ existingTxId: 'tx_1000', amount: 1000 });
  });
});
