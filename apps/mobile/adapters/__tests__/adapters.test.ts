import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}));

vi.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: vi.fn(),
    hasPlayServices: vi.fn(async () => true),
    signIn: vi.fn(async () => ({ type: 'cancelled', data: null })),
    signOut: vi.fn(async () => null),
  },
}));

import {
  SECURE_STORE_CHUNK_SIZE,
  createChunkedSecureStoreAdapter,
  getMobileSupabaseClient,
  type SecureStoreBackend,
} from '../supabase-client';
import { createAndroidNotifier, useToastStore } from '../android-notifier';
import { createAndroidApiClient } from '../android-api-client';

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
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const client = createAndroidApiClient({
      baseUrl: 'https://habitflow.tech',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const result = await client.postJson<{ ok: boolean }>('/api/ai/coach', {
      prompt: 'hello',
    });

    expect(result).toEqual({ ok: true });
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(calledUrl).toBe('https://habitflow.tech/api/ai/coach');
    expect((calledInit.headers as Record<string, string>).Authorization).toBe(
      'Bearer mobile-jwt-token-xyz'
    );

    sessionSpy.mockRestore();
  });
});
