import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { mockCreateClient, mockCreateServerSupabaseClient, mockCookieGetUser, mockBearerGetUser } =
  vi.hoisted(() => ({
    mockCreateClient: vi.fn(),
    mockCreateServerSupabaseClient: vi.fn(),
    mockCookieGetUser: vi.fn(),
    mockBearerGetUser: vi.fn(),
  }));

vi.mock('@supabase/supabase-js', () => ({
  createClient: mockCreateClient,
}));

vi.mock('../server', () => ({
  createServerSupabaseClient: mockCreateServerSupabaseClient,
}));

import { authenticateApiRequest, extractBearerJwt } from '../api-auth';

function makeRequest(headers: Record<string, string> = {}, path = '/api/ai/test') {
  return new NextRequest(new URL(`http://localhost:3000${path}`), {
    method: 'POST',
    headers,
  });
}

describe('extractBearerJwt', () => {
  it('extracts token from standard Bearer Authorization header', () => {
    const req = makeRequest({ authorization: 'Bearer jwt-token-123' });
    expect(extractBearerJwt(req)).toBe('jwt-token-123');
  });

  it('handles case-insensitive bearer scheme and extra whitespace', () => {
    const req = makeRequest({ authorization: '  bearer   jwt-token-456  ' });
    expect(extractBearerJwt(req)).toBe('jwt-token-456');
  });

  it('returns null when header is missing, non-Bearer, or has empty token', () => {
    expect(extractBearerJwt(makeRequest())).toBeNull();
    expect(extractBearerJwt(makeRequest({ authorization: 'Basic dXNlcjpwYXNz' }))).toBeNull();
    expect(extractBearerJwt(makeRequest({ authorization: 'Bearer   ' }))).toBeNull();
    expect(extractBearerJwt(makeRequest({ authorization: 'Bearer' }))).toBeNull();
  });
});

describe('authenticateApiRequest', () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key-real-value';

    mockCreateServerSupabaseClient.mockResolvedValue({
      auth: { getUser: mockCookieGetUser },
    });
    mockCreateClient.mockReturnValue({
      auth: { getUser: mockBearerGetUser },
    });
  });

  afterEach(() => {
    if (originalUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    }
    if (originalKey === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey;
    }
  });

  it('authenticates via cookie fallback when no Authorization header is present', async () => {
    const user = { id: 'cookie-user-1', email: 'web@habitflow.tech' };
    mockCookieGetUser.mockResolvedValueOnce({ data: { user }, error: null });

    const req = makeRequest({ 'x-forwarded-for': '10.50.0.1' }, '/api/ai/cookie-pass');
    const result = await authenticateApiRequest(req);

    expect(result.error).toBeNull();
    expect(result.user).toEqual(user);
    expect(result.supabase).toBeTruthy();
    expect(mockCreateServerSupabaseClient).toHaveBeenCalledTimes(1);
    expect(mockCookieGetUser).toHaveBeenCalledWith();
    expect(mockCreateClient).not.toHaveBeenCalled();
  });

  it('authenticates via Bearer JWT and forwards Authorization header for RLS', async () => {
    const user = { id: 'mobile-user-1', email: 'android@habitflow.tech' };
    mockBearerGetUser.mockResolvedValueOnce({ data: { user }, error: null });

    const req = makeRequest(
      {
        authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.mobile.jwt',
        'x-forwarded-for': '10.50.0.2',
      },
      '/api/ai/bearer-pass'
    );
    const result = await authenticateApiRequest(req);

    expect(result.error).toBeNull();
    expect(result.user).toEqual(user);
    expect(result.supabase).toBeTruthy();
    expect(mockCreateServerSupabaseClient).not.toHaveBeenCalled();
    expect(mockCreateClient).toHaveBeenCalledWith(
      'https://example.supabase.co',
      'anon-key-real-value',
      {
        auth: { persistSession: false, autoRefreshToken: false },
        global: {
          headers: { Authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.mobile.jwt' },
        },
      }
    );
    expect(mockBearerGetUser).toHaveBeenCalledWith('eyJhbGciOiJIUzI1NiJ9.mobile.jwt');
  });

  it('returns 401 when cookie session is missing', async () => {
    mockCookieGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });

    const req = makeRequest({ 'x-forwarded-for': '10.50.0.3' }, '/api/ai/missing-auth');
    const result = await authenticateApiRequest(req);

    expect(result.error).not.toBeNull();
    expect(result.error?.status).toBe(401);
    expect(await result.error?.json()).toEqual({ error: 'Unauthorized' });
  });

  it('returns 401 when Bearer JWT is invalid or rejected by Supabase', async () => {
    mockBearerGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: { message: 'invalid JWT' },
    });

    const req = makeRequest(
      { authorization: 'Bearer invalid-token', 'x-forwarded-for': '10.50.0.4' },
      '/api/ai/invalid-bearer'
    );
    const result = await authenticateApiRequest(req);

    expect(result.error).not.toBeNull();
    expect(result.error?.status).toBe(401);
    expect(await result.error?.json()).toEqual({ error: 'Unauthorized' });
  });

  it('returns 401 when Bearer JWT is sent while Supabase env vars are unconfigured', async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    const req = makeRequest(
      { authorization: 'Bearer some-token', 'x-forwarded-for': '10.50.0.5' },
      '/api/ai/unconfigured-bearer'
    );
    const result = await authenticateApiRequest(req);

    expect(result.error).not.toBeNull();
    expect(result.error?.status).toBe(401);
    expect(mockCreateClient).not.toHaveBeenCalled();
  });

  it('returns 429 with Retry-After when rate limit is exceeded', async () => {
    const user = { id: 'rate-limit-user' };
    mockCookieGetUser.mockResolvedValue({ data: { user }, error: null });

    const config = { limit: 2, windowMs: 60_000 };
    const ip = '10.50.99.99';
    const path = '/api/ai/rate-limit-check';

    const r1 = await authenticateApiRequest(makeRequest({ 'x-forwarded-for': ip }, path), config);
    const r2 = await authenticateApiRequest(makeRequest({ 'x-forwarded-for': ip }, path), config);
    const r3 = await authenticateApiRequest(makeRequest({ 'x-forwarded-for': ip }, path), config);

    expect(r1.error).toBeNull();
    expect(r2.error).toBeNull();
    expect(r3.error).not.toBeNull();
    expect(r3.error?.status).toBe(429);
    expect(r3.error?.headers.get('Retry-After')).toBeTruthy();
    const body = await r3.error?.json();
    expect(body.error).toMatch(/Too many requests/i);
  });
});
