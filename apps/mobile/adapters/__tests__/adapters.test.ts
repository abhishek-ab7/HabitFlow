import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}));

vi.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: vi.fn(),
  openAuthSessionAsync: vi.fn(async () => ({ type: 'cancel' })),
}));

vi.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: vi.fn(),
    hasPlayServices: vi.fn(async () => true),
    signIn: vi.fn(async () => ({ type: 'cancelled', data: null })),
    signOut: vi.fn(async () => null),
  },
}));

import * as WebBrowser from 'expo-web-browser';
import * as SecureStore from 'expo-secure-store';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { normalizeUniversalCaptureResponse } from '../direct-gemini-client';
import {
  SECURE_STORE_CHUNK_SIZE,
  createChunkedSecureStoreAdapter,
  getMobileSupabaseClient,
  signInWithEmail,
  signInWithGoogleAndroid,
  type SecureStoreBackend,
} from '../supabase-client';
import { createAndroidNotifier, useToastStore } from '../android-notifier';
import { createAndroidApiClient } from '../android-api-client';
import { setByokGeminiKey } from '../direct-gemini-client';

function createMemorySecureStore(): {
  backend: SecureStoreBackend;
  store: Map<string, string>;
} {
  const store = new Map<string, string>();
  const backend: SecureStoreBackend = {
    async getItemAsync(key: string) {
      return store.get(key) ?? null;
    },
    async setItemAsync(key: string, value: string) {
      if (value.length > 2048) {
        throw new Error(`Value exceeds Android Keystore 2KB limit (${value.length} chars)`);
      }
      store.set(key, value);
    },
    async deleteItemAsync(key: string) {
      store.delete(key);
    },
  };
  return { backend, store };
}

describe('createChunkedSecureStoreAdapter', () => {
  it('stores, reassembles, and deletes payloads > 5,000 chars across chunks', async () => {
    const { backend, store } = createMemorySecureStore();
    const adapter = createChunkedSecureStoreAdapter(backend);

    const payload = JSON.stringify({
      access_token: 'jwt_header.' + 'a'.repeat(2600) + '.sig',
      refresh_token: 'ref_' + 'b'.repeat(2600),
      user: { id: 'user-123', email: 'android@habitflow.tech' },
    });
    expect(payload.length).toBeGreaterThan(5000);

    await adapter.setItem('sb-auth-token', payload);

    const expectedChunks = Math.ceil(payload.length / SECURE_STORE_CHUNK_SIZE);
    expect(store.get('sb-auth-token__count')).toBe(String(expectedChunks));
    expect(store.has('sb-auth-token')).toBe(false);

    for (let i = 0; i < expectedChunks; i += 1) {
      const chunk = store.get(`sb-auth-token__chunk_${i}`);
      expect(chunk).toBeDefined();
      expect(chunk!.length).toBeLessThanOrEqual(SECURE_STORE_CHUNK_SIZE);
    }

    const restored = await adapter.getItem('sb-auth-token');
    expect(restored).toBe(payload);

    await adapter.removeItem('sb-auth-token');
    expect(store.size).toBe(0);
    expect(await adapter.getItem('sb-auth-token')).toBeNull();
  });

  it('cleans up stale chunks when overwriting a large payload with a small payload', async () => {
    const { backend, store } = createMemorySecureStore();
    const adapter = createChunkedSecureStoreAdapter(backend);

    const large = 'x'.repeat(5500);
    await adapter.setItem('session', large);
    expect(store.get('session__count')).toBe('4');

    await adapter.setItem('session', 'compact-token');
    expect(store.get('session')).toBe('compact-token');
    expect(store.has('session__count')).toBe(false);
    expect(store.has('session__chunk_0')).toBe(false);
    expect(await adapter.getItem('session')).toBe('compact-token');
  });
});

describe('createAndroidNotifier', () => {
  beforeEach(() => {
    useToastStore.getState().dismiss();
  });

  it('pushes and dismisses toasts in useToastStore', () => {
    const notifier = createAndroidNotifier();

    notifier.success('Habit saved', { id: 'toast-1', description: 'Streak +1', durationMs: 0 });
    notifier.error('Sync failed', { id: 'toast-2', durationMs: 0 });
    notifier.warning('Offline mode', { id: 'toast-3', durationMs: 0 });
    notifier.info('Tip', { id: 'toast-4', durationMs: 0 });

    const { toasts } = useToastStore.getState();
    expect(toasts).toHaveLength(4);
    expect(toasts[0]).toEqual({
      id: 'toast-1',
      type: 'success',
      message: 'Habit saved',
      description: 'Streak +1',
    });
    expect(toasts.map((t) => t.type)).toEqual(['success', 'error', 'warning', 'info']);

    notifier.dismiss?.('toast-2');
    expect(useToastStore.getState().toasts.map((t) => t.id)).toEqual([
      'toast-1',
      'toast-3',
      'toast-4',
    ]);

    notifier.dismiss?.();
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });
});

describe('createAndroidApiClient', () => {
  it('attaches Authorization: Bearer <jwt> from Supabase session', async () => {
    const supabase = getMobileSupabaseClient();
    const sessionSpy = vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
      data: {
        session: {
          access_token: 'mobile-jwt-token-xyz',
        } as never,
      },
      error: null,
    });

    const mockFetch = vi.fn(async () => {
      return new Response(JSON.stringify({ greeting: 'Hello', focus: 'Read', quote: 'Start today' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const client = createAndroidApiClient({
      baseUrl: 'https://habitflow.tech',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const result = await client.coachBriefing({
      userData: {}, context: {},
    });

    expect(result).toMatchObject({ greeting: 'Hello', focus: 'Read' });
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(calledUrl).toBe('https://habitflow.tech/api/ai/coach');
    expect((calledInit.headers as Record<string, string>).Authorization).toBe(
      'Bearer mobile-jwt-token-xyz'
    );

    sessionSpy.mockRestore();
  });

  it('falls back to BYOK Gemini API when cloud endpoint returns 401 and a key is saved', async () => {
    vi.mocked(SecureStore.getItemAsync).mockResolvedValueOnce('AIza-test-key');
    await setByokGeminiKey('AIza-test-key');

    const mockFetch = vi.fn(async (url: string) => {
      if (url.includes('generativelanguage.googleapis.com')) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        greeting: 'Hi',
                        focus: 'Focus',
                        energyTip: 'Hydrate',
                        insight: 'Steady',
                        actionPlan: ['Step 1'],
                        quote: 'Keep going',
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const client = createAndroidApiClient({
      baseUrl: 'https://habitflow.tech',
      getAccessToken: async () => 'jwt-token',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const result = await client.coachBriefing({
      userData: { userName: 'Test' },
      context: { todayIso: '2026-12-02', unfinishedTasks: 1, todaysHabits: [], mode: 'briefing' },
    });
    expect(result.focus).toBe('Focus');
    await setByokGeminiKey('');
  });
});

describe('mobile Supabase auth helpers', () => {
  it('throws error returned by signInWithPassword instead of succeeding silently', async () => {
    const supabase = getMobileSupabaseClient();
    const spy = vi.spyOn(supabase.auth, 'signInWithPassword').mockResolvedValue({
      data: { user: null, session: null } as never,
      error: new Error('Invalid login credentials') as never,
    });

    await expect(signInWithEmail('user@example.com', 'wrong')).rejects.toThrow(
      'Invalid login credentials'
    );
    spy.mockRestore();
  });

  it('falls back to browser OAuth PKCE when native Google Sign-In throws DEVELOPER_ERROR', async () => {
    const prevClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'test-web-client.apps.googleusercontent.com';

    const supabase = getMobileSupabaseClient();
    const oauthSpy = vi.spyOn(supabase.auth, 'signInWithOAuth').mockResolvedValue({
      data: { provider: 'google', url: 'https://accounts.google.com/o/oauth2/v2/auth' } as never,
      error: null,
    });
    const exchangeSpy = vi.spyOn(supabase.auth, 'exchangeCodeForSession').mockResolvedValue({
      data: { session: { access_token: 'pkce-jwt' }, user: { id: 'u1' } } as never,
      error: null,
    });
    vi.mocked(GoogleSignin.signIn).mockRejectedValueOnce(
      Object.assign(new Error('DEVELOPER_ERROR'), { code: '10' })
    );
    vi.mocked(WebBrowser.openAuthSessionAsync).mockResolvedValueOnce({
      type: 'success',
      url: 'habitflow://auth/callback?code=auth-code-123',
    } as never);

    try {
      const result = await signInWithGoogleAndroid();
      expect(result).toEqual({ ok: true });
      expect(oauthSpy).toHaveBeenCalledWith({
        provider: 'google',
        options: {
          redirectTo: 'habitflow://auth/callback',
          skipBrowserRedirect: true,
        },
      });
      expect(exchangeSpy).toHaveBeenCalledWith('auth-code-123');
    } finally {
      if (prevClientId === undefined) delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
      else process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = prevClientId;
      oauthSpy.mockRestore();
      exchangeSpy.mockRestore();
    }
  });

  it('does not open browser OAuth when the user cancels native Google Sign-In', async () => {
    const prevClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'test-web-client.apps.googleusercontent.com';
    const openSpy = vi.mocked(WebBrowser.openAuthSessionAsync);
    openSpy.mockClear();
    vi.mocked(GoogleSignin.signIn).mockRejectedValueOnce(
      Object.assign(new Error('The user canceled the sign in request'), { code: 'SIGN_IN_CANCELLED' })
    );

    try {
      await expect(signInWithGoogleAndroid()).rejects.toThrow('Google Sign-In was cancelled');
      expect(openSpy).not.toHaveBeenCalled();
    } finally {
      if (prevClientId === undefined) delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
      else process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = prevClientId;
    }
  });

  it('normalizeUniversalCaptureResponse converts legacy drafts and actions into valid CaptureGraphResult', () => {
    const normalized = normalizeUniversalCaptureResponse({
      summary: 'Zomato & water',
      drafts: [
        { kind: 'expense', title: 'Zomato', amount: 250, category: 'Food' },
        { kind: 'water', waterMl: 500 },
        { kind: 'task', title: 'Finish PR review' },
      ],
    }) as { source: string; actions: Array<Record<string, unknown>> };

    expect(normalized.source).toBe('gemini');
    expect(normalized.actions).toHaveLength(3);
    expect(normalized.actions[0]).toMatchObject({ kind: 'expense', amount: 250, enabled: true, txType: 'expense' });
    expect(normalized.actions[1]).toMatchObject({ kind: 'bio', waterDeltaMl: 500, enabled: true });
    expect(normalized.actions[2]).toMatchObject({ kind: 'task', priority: 'medium', enabled: true });
  });
});
