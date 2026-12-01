import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { GoogleSignin } from '@react-native-google-signin/google-signin';

export const SECURE_STORE_CHUNK_SIZE = 1800;
const RESET_PASSWORD_REDIRECT_URI = 'habitflow://auth/reset-password';

export interface SecureStoreBackend {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export interface ChunkedStorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

function countKey(key: string): string {
  return `${key}__count`;
}

function chunkKey(key: string, index: number): string {
  return `${key}__chunk_${index}`;
}

function parseChunkCount(raw: string | null): number {
  if (!raw) return 0;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * Splits values larger than 1800 characters across `<key>__chunk_0..N` + `<key>__count`
 * so Android Keystore's 2KB per-entry limit never truncates Supabase JWT sessions.
 */
export function createChunkedSecureStoreAdapter(
  backend: SecureStoreBackend = SecureStore
): ChunkedStorageAdapter {
  async function deleteChunkRange(key: string, fromIndex: number, toExclusive: number): Promise<void> {
    for (let i = fromIndex; i < toExclusive; i += 1) {
      await backend.deleteItemAsync(chunkKey(key, i));
    }
  }

  return {
    async getItem(key: string): Promise<string | null> {
      const count = parseChunkCount(await backend.getItemAsync(countKey(key)));
      if (count > 0) {
        const parts: string[] = [];
        for (let i = 0; i < count; i += 1) {
          const part = await backend.getItemAsync(chunkKey(key, i));
          if (part === null) {
            return null;
          }
          parts.push(part);
        }
        return parts.join('');
      }
      return backend.getItemAsync(key);
    },

    async setItem(key: string, value: string): Promise<void> {
      const prevCount = parseChunkCount(await backend.getItemAsync(countKey(key)));

      if (value.length <= SECURE_STORE_CHUNK_SIZE) {
        if (prevCount > 0) {
          await deleteChunkRange(key, 0, prevCount);
          await backend.deleteItemAsync(countKey(key));
        }
        await backend.setItemAsync(key, value);
        return;
      }

      const chunks: string[] = [];
      for (let offset = 0; offset < value.length; offset += SECURE_STORE_CHUNK_SIZE) {
        chunks.push(value.slice(offset, offset + SECURE_STORE_CHUNK_SIZE));
      }

      for (let i = 0; i < chunks.length; i += 1) {
        await backend.setItemAsync(chunkKey(key, i), chunks[i]);
      }
      await backend.setItemAsync(countKey(key), String(chunks.length));

      if (prevCount > chunks.length) {
        await deleteChunkRange(key, chunks.length, prevCount);
      }

      // Clear any previous unchunked single-key entry
      await backend.deleteItemAsync(key).catch(() => undefined);
    },

    async removeItem(key: string): Promise<void> {
      const count = parseChunkCount(await backend.getItemAsync(countKey(key)));
      if (count > 0) {
        await deleteChunkRange(key, 0, count);
        await backend.deleteItemAsync(countKey(key));
      }
      await backend.deleteItemAsync(key);
    },
  };
}

let cachedSupabaseClient: SupabaseClient | null = null;
let googleSignInConfigured = false;

export function getMobileSupabaseClient(): SupabaseClient {
  if (cachedSupabaseClient) {
    return cachedSupabaseClient;
  }

  const supabaseUrl =
    process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || 'https://placeholder.supabase.co';
  const supabaseAnonKey =
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() || 'placeholder-anon-key';

  cachedSupabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      storage: createChunkedSecureStoreAdapter(SecureStore),
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  return cachedSupabaseClient;
}

export async function signInWithEmail(email: string, password: string) {
  return getMobileSupabaseClient().auth.signInWithPassword({
    email: email.trim(),
    password,
  });
}

export async function signUpWithEmail(email: string, password: string) {
  return getMobileSupabaseClient().auth.signUp({
    email: email.trim(),
    password,
  });
}

export async function signInWithGoogleAndroid() {
  if (!googleSignInConfigured) {
    GoogleSignin.configure({
      webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    });
    googleSignInConfigured = true;
  }

  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();

  if (response.type !== 'success') {
    throw new Error('Google Sign-In was cancelled');
  }

  const idToken = response.data.idToken;
  if (!idToken) {
    throw new Error('Google Sign-In did not return an ID token');
  }

  return getMobileSupabaseClient().auth.signInWithIdToken({
    provider: 'google',
    token: idToken,
  });
}

export async function signOutAndroid() {
  try {
    await GoogleSignin.signOut();
  } catch {
    // User may not have signed in with Google
  }
  return getMobileSupabaseClient().auth.signOut();
}

export async function requestPasswordResetAndroid(email: string) {
  return getMobileSupabaseClient().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: RESET_PASSWORD_REDIRECT_URI,
  });
}

function parseUrlParams(url: string): Record<string, string> {
  const params: Record<string, string> = {};
  const queryStart = url.indexOf('?');
  const hashStart = url.indexOf('#');

  const segments: string[] = [];
  if (queryStart !== -1) {
    const queryEnd = hashStart !== -1 && hashStart > queryStart ? hashStart : url.length;
    segments.push(url.slice(queryStart + 1, queryEnd));
  }
  if (hashStart !== -1) {
    segments.push(url.slice(hashStart + 1));
  }

  for (const segment of segments) {
    const search = new URLSearchParams(segment);
    search.forEach((val, key) => {
      params[key] = val;
    });
  }

  return params;
}

export async function handleResetPasswordDeepLink(
  url: string
): Promise<{ ok: boolean; error?: string }> {
  const params = parseUrlParams(url);
  const supabase = getMobileSupabaseClient();

  if (params.error_description || params.error) {
    return {
      ok: false,
      error: params.error_description || params.error,
    };
  }

  if (params.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(params.code);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }

  if (params.access_token && params.refresh_token) {
    const { error } = await supabase.auth.setSession({
      access_token: params.access_token,
      refresh_token: params.refresh_token,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }

  return { ok: false, error: 'Missing recovery token in reset link' };
}

export async function updatePasswordAndroid(newPassword: string) {
  return getMobileSupabaseClient().auth.updateUser({
    password: newPassword,
  });
}
