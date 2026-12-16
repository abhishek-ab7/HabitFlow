import {
  createHabitFlowApiClient,
  type HabitFlowApiClient,
} from '@habitflow/ai-contracts';
import { getMobileSupabaseClient } from './supabase-client';
import { executeDirectGeminiFallback, getByokGeminiKey } from './direct-gemini-client';

const DEFAULT_API_BASE_URL = 'https://habitflow.tech';

export interface AndroidApiClientOptions {
  baseUrl?: string;
  getAccessToken?: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

async function resolveSupabaseAccessToken(): Promise<string | null> {
  try {
    const {
      data: { session },
    } = await getMobileSupabaseClient().auth.getSession();
    return session?.access_token ?? null;
  } catch {
    return null;
  }
}

export function createAndroidApiClient(
  options?: AndroidApiClientOptions
): HabitFlowApiClient {
  const baseUrl =
    options?.baseUrl?.trim() ||
    process.env.EXPO_PUBLIC_API_BASE_URL?.trim() ||
    DEFAULT_API_BASE_URL;
  const getToken = options?.getAccessToken ?? resolveSupabaseAccessToken;

  return createHabitFlowApiClient({
    baseUrl,
    getAccessToken: getToken,
    fetchImpl: options?.fetchImpl,
    timeoutMs: options?.timeoutMs,
    fallback: {
      getKey: getByokGeminiKey,
      generate: request => executeDirectGeminiFallback(request, options?.fetchImpl),
    },
  });
}
