import { describe, expect, it, vi } from 'vitest';
import {
  FinanceFoodExtractionSchema,
  FitnessBioExtractionSchema,
  HabitFlowApiError,
  RecentTransactionRefSchema,
  TasksExtractionSchema,
  WeeklyReviewDigestInputSchema,
  WeeklyReviewOutputSchema,
  createHabitFlowApiClient,
  responseSchemas,
} from '../index';

function makeJsonResponse(body: unknown, init?: { status?: number; headers?: Record<string, string> }) {
  return new Response(JSON.stringify(body), {
    status: init?.status ?? 200,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
}

describe('createHabitFlowApiClient', () => {
  it('injects Authorization Bearer token and resolves absolute Android URLs', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      makeJsonResponse({ transcript: 'spent 250 on coffee' })
    );
    const client = createHabitFlowApiClient({
      baseUrl: 'https://habitflow.tech/',
      getAccessToken: async () => 'jwt-android-token-123',
      fetchImpl: fetchMock,
    });

    const result = await client.transcribeAudio({
      audioBase64: 'YWJj',
      mimeType: 'audio/m4a',
    });

    expect(result).toEqual({ transcript: 'spent 250 on coffee' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://habitflow.tech/api/ai/transcribe-audio');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer jwt-android-token-123',
    });
  });

  it('uses relative URL and omits Authorization header in cookie-only Web mode', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      makeJsonResponse({ answer: 'Safe to spend ₹1,200/day', source: 'local', model: 'local-analyzer' })
    );
    const client = createHabitFlowApiClient({
      baseUrl: '',
      getAccessToken: async () => null,
      fetchImpl: fetchMock,
    });

    const res = await client.financeQa({ question: 'What is my daily safe spend?' });
    expect(res.source).toBe('local');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/ai/finance-qa');
    expect(init?.headers).toEqual({ 'Content-Type': 'application/json' });
    expect((init?.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('classifies 401 as UNAUTHORIZED (non-retryable)', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      makeJsonResponse({ error: 'Unauthorized' }, { status: 401 })
    );
    const client = createHabitFlowApiClient({
      baseUrl: 'https://habitflow.tech',
      getAccessToken: async () => 'expired-jwt',
      fetchImpl: fetchMock,
    });

    await expect(client.coachBriefing({ userData: {}, context: {} })).rejects.toMatchObject({
      name: 'HabitFlowApiError',
      code: 'UNAUTHORIZED',
      status: 401,
      retryable: false,
    });
  });

  it('classifies 429 as RATE_LIMITED and extracts retryAfter from header or body', async () => {
    const fetchHeader = vi.fn<typeof fetch>().mockResolvedValue(
      makeJsonResponse(
        { error: 'Too many requests' },
        { status: 429, headers: { 'Retry-After': '45' } }
      )
    );
    const clientHeader = createHabitFlowApiClient({
      baseUrl: 'https://habitflow.tech',
      getAccessToken: async () => 'token',
      fetchImpl: fetchHeader,
    });

    await expect(clientHeader.parseExpense({ rawText: 'chai 20' })).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      status: 429,
      retryAfter: 45,
      retryable: true,
    });

    const fetchBody = vi.fn<typeof fetch>().mockResolvedValue(
      makeJsonResponse({ error: 'Quota hit', retryAfter: 18 }, { status: 429 })
    );
    const clientBody = createHabitFlowApiClient({
      baseUrl: 'https://habitflow.tech',
      getAccessToken: async () => 'token',
      fetchImpl: fetchBody,
    });

    await expect(clientBody.parseExpense({ rawText: 'chai 20' })).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      status: 429,
      retryAfter: 18,
      retryable: true,
    });
  });

  it('classifies 503 as AI_UNAVAILABLE and network rejections as NETWORK_OFFLINE', async () => {
    const fetch503 = vi.fn<typeof fetch>().mockResolvedValue(
      makeJsonResponse({ error: 'AI features are currently disabled' }, { status: 503 })
    );
    const client503 = createHabitFlowApiClient({
      baseUrl: 'https://habitflow.tech',
      getAccessToken: async () => 'token',
      fetchImpl: fetch503,
    });

    await expect(client503.scanReceipt({ images: [] })).rejects.toMatchObject({
      code: 'AI_UNAVAILABLE',
      status: 503,
      retryable: true,
    });

    const fetchOffline = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));
    const clientOffline = createHabitFlowApiClient({
      baseUrl: 'https://habitflow.tech',
      getAccessToken: async () => 'token',
      fetchImpl: fetchOffline,
    });

    await expect(clientOffline.universalCapture({ text: 'bought milk 60' })).rejects.toMatchObject({
      code: 'NETWORK_OFFLINE',
      status: 0,
      retryable: true,
    });
  });

  it('aborts and classifies as TIMEOUT when request exceeds timeoutMs', async () => {
    const fetchHanging = vi.fn<typeof fetch>().mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const abortErr = new Error('The operation was aborted');
            abortErr.name = 'AbortError';
            reject(abortErr);
          });
        })
    );

    const client = createHabitFlowApiClient({
      baseUrl: 'https://habitflow.tech',
      getAccessToken: async () => 'token',
      fetchImpl: fetchHanging,
      timeoutMs: 25,
    });

    try {
      await client.universalCapture({ text: 'gym 45 mins' });
      expect.unreachable('Should have timed out');
    } catch (err) {
      expect(err).toBeInstanceOf(HabitFlowApiError);
      expect((err as HabitFlowApiError).code).toBe('TIMEOUT');
      expect((err as HabitFlowApiError).retryable).toBe(true);
    }
  });

  it('retries offline and timed-out cloud requests through the validated direct transport', async () => {
    for (const offline of [true, false]) {
      const generate = vi.fn(async () => ({ transcript: 'hello' }));
      const client = createHabitFlowApiClient({
        baseUrl: '', getAccessToken: async () => 'token', timeoutMs: 15,
        fetchImpl: async (_url, init) => {
          if (offline) throw new TypeError('Offline');
          return new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', reject));
        },
        fallback: { getKey: async () => 'key', generate },
      });
      await expect(client.transcribeAudio({ audioBase64: 'AA==', mimeType: 'audio/m4a' }))
        .resolves.toEqual({ transcript: 'hello' });
      expect(generate).toHaveBeenCalledOnce();
    }
  });

  it('checks direct output and keeps cancellation and token issuance out of content generation', async () => {
    const generate = vi.fn(async () => ({ transcript: 42 }));
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Offline'));
    const client = createHabitFlowApiClient({
      baseUrl: '', getAccessToken: async () => null, fetchImpl,
      fallback: { getKey: async () => 'key', generate },
    });
    const body = { audioBase64: 'AA==', mimeType: 'audio/m4a' };
    await expect(client.transcribeAudio(body)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    expect(fetchImpl).not.toHaveBeenCalled();
    const controller = new AbortController();
    controller.abort();
    await expect(client.transcribeAudio(body, { signal: controller.signal })).rejects.toThrow();
    await expect(client.createLiveToken()).rejects.toMatchObject({ code: 'NETWORK_OFFLINE' });
    expect(generate).toHaveBeenCalledOnce();
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it('routes all methods and rejects malformed success payloads to their exact /api/ai/* endpoints', async () => {
    const calledPaths: string[] = [];
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      calledPaths.push(String(input));
      return makeJsonResponse({ ok: true });
    });

    const client = createHabitFlowApiClient({
      baseUrl: '',
      getAccessToken: async () => null,
      fetchImpl: fetchMock,
    });

    const results = await Promise.allSettled([
      client.universalCapture({ text: 'paid 100' }),
      client.transcribeAudio({ audioBase64: 'AA==', mimeType: 'audio/m4a' }),
      client.financeQa({ question: 'spend?' }),
      client.coachBriefing({ userData: {}, context: {} }),
      client.weeklyReview({
        todayIso: '2026-12-01',
        weeklyCompletionRate: 80,
        safeToSpendMonthly: 20000,
        safeToSpendDaily: 700,
        junkSpend14dInr: 400,
        emptyKcal14d: 900,
        workouts7dCount: 4,
        avgSteps7d: 8500,
        catalog: { habits: [], categories: [], tasks: [] },
      }),
      client.scanReceipt({ images: [{ data: 'AA==', mimeType: 'image/jpeg' }] }),
      client.parseExpense({ rawText: 'zomato 320' }),
      client.analyzeGoal({ goal: { id: 'g1', title: 'Run 10k' } }),
      client.generateMilestones({
        goal: { id: 'g1', title: 'Run 10k', deadline: '2027-01-01', areaOfLife: 'Health' },
      }),
      client.generateSubtasks({ title: 'Ship APK' }),
      client.prioritizeTask({
        task: { id: 't1', title: 'Fix sync' },
        userContext: {},
      }),
      client.recommendHabits({
        goals: [{ id: 'g1', title: 'Fitness', areaOfLife: 'Health' }],
        currentHabits: [],
      }),
      client.suggestHabitStacks({
        existingHabits: [
          { id: 'h1', name: 'Water', category: 'Health', currentStreak: 5, completionRate: 90 },
          { id: 'h2', name: 'Stretch', category: 'Health', currentStreak: 2, completionRate: 60 },
        ],
      }),
      client.generateHabitDescription({ habit: { name: 'Read', category: 'Mind' } }),
      client.personalizeQuote({ userContext: { userName: 'Abhishek' } }),
      client.createLiveToken(),
    ]);
    for (const result of results) expect(result).toMatchObject({ status: 'rejected', reason: { code: 'INVALID_RESPONSE' } });

    expect(calledPaths).toEqual([
      '/api/ai/universal-capture',
      '/api/ai/transcribe-audio',
      '/api/ai/finance-qa',
      '/api/ai/coach',
      '/api/ai/weekly-review',
      '/api/ai/scan-receipt',
      '/api/ai/parse-expense',
      '/api/ai/analyze-goal',
      '/api/ai/generate-milestones',
      '/api/ai/generate-subtasks',
      '/api/ai/prioritize-task',
      '/api/ai/recommend-habits',
      '/api/ai/suggest-habit-stacks',
      '/api/ai/generate-habit-description',
      '/api/ai/personalize-quote',
      '/api/ai/live-token',
    ]);
  });
});

describe('Zod contract schemas', () => {
  it('parses and coerces capture extraction and recent transaction schemas', () => {
    const ff = FinanceFoodExtractionSchema.parse({
      expenses: [{ title: 'Swiggy', amount: '450', isJunkFood: true }],
      meals: [{ name: 'Paneer Bowl', calories: '520', proteinG: '34' }],
    });
    expect(ff.expenses[0].amount).toBe(450);
    expect(ff.meals[0].proteinG).toBe(34);

    const fb = FitnessBioExtractionSchema.parse({
      workouts: [{ title: 'Push Day', durationMinutes: '55' }],
      bio: { stepsExact: '9200', sleepHours: '7.5' },
    });
    expect(fb.workouts[0].durationMinutes).toBe(55);
    expect(fb.bio?.stepsExact).toBe(9200);

    const tasks = TasksExtractionSchema.parse({});
    expect(tasks.tasks).toEqual([]);

    const tx = RecentTransactionRefSchema.parse({
      id: 'tx-1',
      title: 'Zomato',
      amount: '320',
      date: '2026-12-01',
    });
    expect(tx.amount).toBe(320);
    expect(RecentTransactionRefSchema.safeParse({ id: '', amount: -10, date: '20' }).success).toBe(
      false
    );
  });

  it('validates weekly review digest input and discriminated proposal output schemas', () => {
    const input = WeeklyReviewDigestInputSchema.parse({
      todayIso: '2026-12-01',
      weeklyCompletionRate: '76',
      safeToSpendMonthly: '24000',
      safeToSpendDaily: '800',
      junkSpend14dInr: '650',
      emptyKcal14d: '1400',
      workouts7dCount: '4',
      avgSteps7d: '8100',
      catalog: {
        habits: [{ id: 'h1', name: 'Read 20m', targetDaysPerWeek: '5' }],
        categories: [{ id: 'c1', name: 'Food', slug: 'food-dining' }],
        tasks: [{ id: 't1', title: 'Review budget', priority: 'high' }],
      },
    });
    expect(input.weeklyCompletionRate).toBe(76);

    const output = WeeklyReviewOutputSchema.parse({
      rootCause: {
        headline: 'Late-night delivery spikes',
        explanation: 'Low sleep correlated with junk food spend.',
        primaryDomain: 'cross_domain',
      },
      proposals: [
        {
          id: 'p1',
          domain: 'habit',
          habitId: 'h1',
          title: 'Lower floor to 2 minutes',
          rationale: 'Protect streak on busy days',
          actionType: 'set_two_minute_floor',
          payload: { twoMinuteVersion: 'Read 1 page' },
        },
        {
          id: 'p2',
          domain: 'task',
          title: 'Lock top MIT',
          rationale: 'Start Monday focused',
          actionType: 'preselect_mits',
          payload: { taskIds: ['t1'] },
        },
      ],
      source: 'gemini',
    });
    expect(output.proposals).toHaveLength(2);
  });

  it('validates multi-tx scan-receipt fields', () => {

    const scanResult = responseSchemas['/api/ai/scan-receipt'].parse({
      items: [
        {
          id: 'draft-1',
          title: 'Zomato',
          merchantName: 'Zomato',
          amount: 340,
          type: 'expense',
          date: '2026-12-20',
          categorySlug: 'food-dining',
          paymentMethodType: 'upi',
          confidence: 0.92,
          sourceImageIndex: 0,
          extractionSource: 'gemini',
          isMultiTransactionImage: true,
        },
        {
          id: 'draft-2',
          title: 'Uber',
          merchantName: 'Uber',
          amount: 185,
          type: 'expense',
          date: '2026-12-20',
          categorySlug: 'transport-fuel',
          paymentMethodType: 'upi',
          confidence: 0.88,
          sourceImageIndex: 1,
          extractionSource: 'offline_ocr',
          isMultiTransactionImage: false,
        },
      ],
    });
    expect(scanResult.items[0].sourceImageIndex).toBe(0);
    expect(scanResult.items[0].extractionSource).toBe('gemini');
    expect(scanResult.items[0].isMultiTransactionImage).toBe(true);
    expect(scanResult.items[1].extractionSource).toBe('offline_ocr');
  });
});
