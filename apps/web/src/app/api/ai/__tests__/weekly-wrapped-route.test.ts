import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { mockGetUser, mockResolveKeys, mockFailover, mockCacheGet, mockCacheSet } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockResolveKeys: vi.fn(),
  mockFailover: vi.fn(),
  mockCacheGet: vi.fn(),
  mockCacheSet: vi.fn(),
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

vi.mock('@/lib/ai/cache', () => ({
  getCachedResponse: mockCacheGet,
  setCachedResponse: mockCacheSet,
}));

import { POST } from '../weekly-wrapped/route';

const VALID_PAYLOAD = {
  periodLabel: 'Dec 15 – Dec 21',
  txFingerprint: 'fp-abc-123',
  totalSpentInr: 4200,
  prevWeekSpentInr: 5000,
  deltaPct: -16,
  totalIncomeInr: 0,
  totalInvestedInr: 2000,
  txCount: 9,
  topCategoryName: 'Food & Dining',
  topCategorySharePct: 45,
  topMerchantName: 'Swiggy',
  noSpendDaysCount: 3,
  peakSpendDayLabel: 'Sat',
  peakSpendAmountInr: 1800,
  junkSpendInr: 250,
  workoutCount: 4,
  habitCompletionRatePct: 86,
  localInsights: ['You spent 16% less than last week.'],
};

describe('POST /api/ai/weekly-wrapped', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-wrapped-1' } } });
    mockResolveKeys.mockReturnValue(['test-key']);
    mockCacheGet.mockResolvedValue(null);
    mockCacheSet.mockResolvedValue(undefined);
  });

  it('returns 401 when unauthenticated', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null } });
    const req = new NextRequest(new URL('http://localhost:3000/api/ai/weekly-wrapped'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.8.0.1' },
      body: JSON.stringify(VALID_PAYLOAD),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('returns 400 for invalid payload', async () => {
    const req = new NextRequest(new URL('http://localhost:3000/api/ai/weekly-wrapped'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.8.0.2' },
      body: JSON.stringify({ periodLabel: '' }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it('returns 503 with AI_UNAVAILABLE when Gemini keys are missing', async () => {
    mockResolveKeys.mockReturnValueOnce([]);
    const req = new NextRequest(new URL('http://localhost:3000/api/ai/weekly-wrapped'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.8.0.3' },
      body: JSON.stringify(VALID_PAYLOAD),
    });
    const res = await POST(req);
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.code).toBe('AI_UNAVAILABLE');
  });

  it('returns cached response without calling Gemini on cache hit', async () => {
    const cached = {
      badgeTitle: 'Steady Saver',
      slideHeadlines: ['H1', 'H2', 'H3', 'H4', 'H5', 'H6'],
      aiTakeaway: 'Great discipline this week.',
    };
    mockCacheGet.mockResolvedValueOnce(cached);

    const req = new NextRequest(new URL('http://localhost:3000/api/ai/weekly-wrapped'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.8.0.4' },
      body: JSON.stringify(VALID_PAYLOAD),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(cached);
    expect(mockFailover).not.toHaveBeenCalled();
    expect(mockCacheGet).toHaveBeenCalledWith('weekly-wrapped:user-wrapped-1:fp-abc-123');
  });

  it('generates narration via Gemini and caches for 86400s', async () => {
    const aiOutput = {
      badgeTitle: 'Zero-Spend Ninja',
      slideHeadlines: [
        '16% leaner spend week',
        'Food & Dining led at 45%',
        '3 calm no-spend days',
        '4 workouts & ₹2,000 SIP',
        'Momentum is compounding',
        'Keep the streak alive',
      ],
      aiTakeaway: 'Strong week: 3 no-spend days and ₹2,000 invested while cutting total spend by 16%.',
    };
    mockFailover.mockResolvedValueOnce({ text: JSON.stringify(aiOutput) });

    const req = new NextRequest(new URL('http://localhost:3000/api/ai/weekly-wrapped'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.8.0.5' },
      body: JSON.stringify(VALID_PAYLOAD),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(aiOutput);
    expect(mockCacheSet).toHaveBeenCalledWith('weekly-wrapped:user-wrapped-1:fp-abc-123', aiOutput, 86400);
  });
});
