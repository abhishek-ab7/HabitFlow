import {
  createHabitFlowApiClient,
  HabitFlowApiError,
  type ApiRequestOptions,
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

  const baseClient = createHabitFlowApiClient({
    baseUrl,
    getAccessToken: getToken,
    fetchImpl: options?.fetchImpl,
    timeoutMs: options?.timeoutMs,
  });

  async function postWithByokFallback<TResponse, TBody = unknown>(
    path: string,
    body: TBody,
    reqOptions?: ApiRequestOptions
  ): Promise<TResponse> {
    const token = await getToken();
    const hasByok = Boolean(await getByokGeminiKey());

    if (!token && hasByok) {
      return executeDirectGeminiFallback<TResponse>(path, body, options?.fetchImpl);
    }

    try {
      return await baseClient.postJson<TResponse, TBody>(path, body, reqOptions);
    } catch (err) {
      const canFallback =
        err instanceof HabitFlowApiError &&
        (err.code === 'UNAUTHORIZED' ||
          err.status === 404 ||
          err.code === 'AI_UNAVAILABLE' ||
          err.code === 'SERVER_ERROR');

      if (canFallback && hasByok) {
        return executeDirectGeminiFallback<TResponse>(path, body, options?.fetchImpl);
      }
      if (err instanceof HabitFlowApiError && (err.code === 'UNAUTHORIZED' || err.status === 404)) {
        throw new HabitFlowApiError({
          message:
            'AI requires a signed-in session (with deployed API auth) or a Gemini API key in Settings -> AI.',
          code: err.code,
          status: err.status,
        });
      }
      throw err;
    }
  }

  return {
    ...baseClient,
    postJson: postWithByokFallback,
    universalCapture: (payload, reqOpts) => postWithByokFallback('/api/ai/universal-capture', payload, reqOpts),
    transcribeAudio: (payload, reqOpts) => postWithByokFallback('/api/ai/transcribe-audio', payload, reqOpts),
    financeQa: (payload, reqOpts) => postWithByokFallback('/api/ai/finance-qa', payload, reqOpts),
    coachBriefing: (payload, reqOpts) => postWithByokFallback('/api/ai/coach', payload, reqOpts),
    weeklyReview: (payload, reqOpts) => postWithByokFallback('/api/ai/weekly-review', payload, reqOpts),
    scanReceipt: (payload, reqOpts) => postWithByokFallback('/api/ai/scan-receipt', payload, reqOpts),
    parseExpense: (payload, reqOpts) => postWithByokFallback('/api/ai/parse-expense', payload, reqOpts),
    analyzeGoal: (payload, reqOpts) => postWithByokFallback('/api/ai/analyze-goal', payload, reqOpts),
    generateMilestones: (payload, reqOpts) => postWithByokFallback('/api/ai/generate-milestones', payload, reqOpts),
    generateSubtasks: (payload, reqOpts) => postWithByokFallback('/api/ai/generate-subtasks', payload, reqOpts),
    prioritizeTask: (payload, reqOpts) => postWithByokFallback('/api/ai/prioritize-task', payload, reqOpts),
    recommendHabits: (payload, reqOpts) => postWithByokFallback('/api/ai/recommend-habits', payload, reqOpts),
    suggestHabitStacks: (payload, reqOpts) => postWithByokFallback('/api/ai/suggest-habit-stacks', payload, reqOpts),
    generateHabitDescription: (payload, reqOpts) =>
      postWithByokFallback('/api/ai/generate-habit-description', payload, reqOpts),
    personalizeQuote: (payload, reqOpts) => postWithByokFallback('/api/ai/personalize-quote', payload, reqOpts),
  };
}
