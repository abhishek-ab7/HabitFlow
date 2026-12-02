import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import {
  createChunkedSecureStoreAdapter,
  SECURE_STORE_CHUNK_SIZE,
  type ChunkedStorageAdapter,
  type SecureStoreBackend,
} from './secure-store-adapter';

export {
  createChunkedSecureStoreAdapter,
  SECURE_STORE_CHUNK_SIZE,
  type ChunkedStorageAdapter,
  type SecureStoreBackend,
};

WebBrowser.maybeCompleteAuthSession?.();

const RESET_PASSWORD_REDIRECT_URI = 'habitflow://auth/reset-password';
const OAUTH_REDIRECT_URI = 'habitflow://auth/callback';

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
      flowType: 'pkce',
    },
  });

  return cachedSupabaseClient;
}

export async function signInWithEmail(email: string, password: string) {
  const result = await getMobileSupabaseClient().auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (result.error) {
    throw result.error;
  }
  return result;
}

export async function signUpWithEmail(email: string, password: string) {
  const result = await getMobileSupabaseClient().auth.signUp({
    email: email.trim(),
    password,
  });
  if (result.error) {
    throw result.error;
  }
  return result;
}

function getErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code?: unknown }).code ?? '');
  }
  return '';
}

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err ?? '');
}

function isUserCancelledError(err: unknown): boolean {
  const code = getErrorCode(err).toUpperCase();
  if (code === 'SIGN_IN_CANCELLED' || code === '12501' || code === '-5') {
    return true;
  }
  return /sign[_ ]?in.*cancel|cancel.*sign[_ ]?in/i.test(getErrorMessage(err));
}

function isNativeGoogleFallbackError(err: unknown): boolean {
  const code = getErrorCode(err).toUpperCase();
  if (
    code === 'DEVELOPER_ERROR' ||
    code === '10' ||
    code === 'PLAY_SERVICES_NOT_AVAILABLE' ||
    code === 'IN_PROGRESS'
  ) {
    return true;
  }
  return /developer_error|play\s*services|webclientid|api\s*exception:\s*10/i.test(
    getErrorMessage(err)
  );
}

async function signInWithGoogleOAuthBrowser(): Promise<{ ok: boolean }> {
  const supabase = getMobileSupabaseClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: OAUTH_REDIRECT_URI,
      skipBrowserRedirect: true,
    },
  });

  if (error) {
    throw error;
  }
  if (!data?.url) {
    throw new Error('Google OAuth URL was not returned by Supabase');
  }

  const result = await WebBrowser.openAuthSessionAsync(data.url, OAUTH_REDIRECT_URI);
  if (result.type === 'success' && 'url' in result && result.url) {
    const applied = await applyAuthSessionFromUrl(result.url);
    if (!applied.ok) {
      throw new Error(applied.error ?? 'Failed to complete Google sign-in');
    }
    return { ok: true };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  if (sessionData.session) {
    return { ok: true };
  }

  throw new Error('Google Sign-In was cancelled');
}

export async function signInWithGoogleAndroid() {
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  if (!webClientId) {
    return signInWithGoogleOAuthBrowser();
  }

  try {
    if (!googleSignInConfigured) {
      GoogleSignin.configure({ webClientId });
      googleSignInConfigured = true;
    }

    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();

    if (response.type !== 'success') {
      throw new Error('Google Sign-In was cancelled');
    }

    const idToken = response.data.idToken;
    if (!idToken) {
      return signInWithGoogleOAuthBrowser();
    }

    const authResult = await getMobileSupabaseClient().auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
    });
    if (authResult.error) {
      throw authResult.error;
    }
    return authResult;
  } catch (err) {
    if (isUserCancelledError(err)) {
      throw new Error('Google Sign-In was cancelled');
    }
    if (isNativeGoogleFallbackError(err)) {
      return signInWithGoogleOAuthBrowser();
    }
    throw err;
  }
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
  const result = await getMobileSupabaseClient().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: RESET_PASSWORD_REDIRECT_URI,
  });
  if (result.error) {
    throw result.error;
  }
  return result;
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

export async function applyAuthSessionFromUrl(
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

  return { ok: false, error: 'Missing authentication token in callback link' };
}

export async function handleResetPasswordDeepLink(
  url: string
): Promise<{ ok: boolean; error?: string }> {
  return applyAuthSessionFromUrl(url);
}

export async function updatePasswordAndroid(newPassword: string) {
  const result = await getMobileSupabaseClient().auth.updateUser({
    password: newPassword,
  });
  if (result.error) {
    throw result.error;
  }
  return result;
}
