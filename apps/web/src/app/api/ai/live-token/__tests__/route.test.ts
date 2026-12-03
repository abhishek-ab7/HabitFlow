import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { DEFAULT_GEMINI_LIVE_MODEL } from '@habitflow/ai-contracts';

const { mockGetUser, mockResolveKey } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockResolveKey: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
  })),
}));

vi.mock('@/lib/ai/gemini-server', () => ({
  resolveGeminiApiKey: mockResolveKey,
}));

import { POST } from '../route';

function makeLiveTokenReq(body?: Record<string, unknown>, ip = '10.9.0.1') {
  return new NextRequest(new URL('http://localhost:3000/api/ai/live-token'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': ip,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe('POST /api/ai/live-token', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-live-1' } } });
    mockResolveKey.mockReturnValue('test-gemini-key');
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('returns 401 when unauthenticated', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await POST(makeLiveTokenReq({}, '10.9.0.2'));
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.error).toBe('Unauthorized');
  });

  it('returns 503 when Gemini API key is missing', async () => {
    mockResolveKey.mockReturnValueOnce(null);

    const res = await POST(makeLiveTokenReq({}, '10.9.0.3'));
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.error).toMatch(/Gemini API key/i);
  });

  it('returns 200 and mints an ephemeral token with AUDIO liveConnectConstraints', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({ name: 'auth_tokens/ephemeral-xyz-123' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    global.fetch = fetchMock as unknown as typeof fetch;

    const res = await POST(makeLiveTokenReq({}, '10.9.0.4'));
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.token).toBe('auth_tokens/ephemeral-xyz-123');
    expect(json.model).toBe(DEFAULT_GEMINI_LIVE_MODEL);
    expect(typeof json.expiresAt).toBe('string');
    expect(Number.isNaN(Date.parse(json.expiresAt))).toBe(false);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0];
    expect(calledUrl).toBe(
      'https://generativelanguage.googleapis.com/v1beta/auth_tokens?key=test-gemini-key'
    );
    expect(calledInit.method).toBe('POST');

    const sentBody = JSON.parse(calledInit.body as string);
    expect(sentBody.uses).toBe(1);
    expect(typeof sentBody.expireTime).toBe('string');
    expect(typeof sentBody.newSessionExpireTime).toBe('string');
    expect(sentBody.liveConnectConstraints).toEqual({
      model: DEFAULT_GEMINI_LIVE_MODEL,
      config: {
        responseModalities: ['AUDIO'],
      },
    });
  });
});
