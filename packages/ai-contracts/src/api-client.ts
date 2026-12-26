import { z } from 'zod';
import { responseSchemas, type IntelligenceRoute } from './response-schemas';
import type { CaptureGraphResult, UniversalCaptureApiInput } from './capture-state';
import type { CoachSwarmOutput } from './coach-swarm-types';
import type { LiveTokenResponse } from './gemini-live';
import type {
  CoachBriefingInput,
  ExpenseParseInput,
  FinanceQaInput,
  FinanceQaOutput,
  HabitDescriptionInput,
  HabitDescriptionOutput,
  HabitRecommendationInput,
  HabitRecommendationOutput,
  HabitStackingInput,
  HabitStackingOutput,
  MilestoneGenerationInput,
  MilestoneGenerationOutput,
  ParseExpenseApiResponse,
  QuotePersonalizationInput,
  QuotePersonalizationOutput,
  ScanReceiptInput,
  ScanReceiptOutput,
  SmartGoalAnalysisInput,
  SmartGoalAnalysisOutput,
  SubtaskGenerationInput,
  SubtaskGenerationOutput,
  TaskPriorityInput,
  TaskPriorityOutput,
  TranscribeAudioInput,
  TranscribeAudioOutput,
} from './types';
import type { WeeklyReviewDigestInput, WeeklyReviewOutput } from './weekly-review-schemas';
import type {
  WeeklyWrappedNarrationInput,
  WeeklyWrappedNarrationOutput,
} from './weekly-wrapped-schemas';

export type HabitFlowApiErrorCode =
  | 'UNAUTHORIZED'
  | 'RATE_LIMITED'
  | 'AI_UNAVAILABLE'
  | 'NETWORK_OFFLINE'
  | 'TIMEOUT'
  | 'INVALID_RESPONSE'
  | 'BAD_REQUEST'
  | 'SERVER_ERROR';

const RETRYABLE_CODES = new Set<HabitFlowApiErrorCode>([
  'RATE_LIMITED',
  'AI_UNAVAILABLE',
  'NETWORK_OFFLINE',
  'TIMEOUT',
  'SERVER_ERROR',
]);

export class HabitFlowApiError extends Error {
  readonly code: HabitFlowApiErrorCode;
  readonly status: number;
  readonly retryAfter?: number;
  readonly details?: string;
  readonly retryable: boolean;

  constructor(params: {
    message: string;
    code: HabitFlowApiErrorCode;
    status: number;
    retryAfter?: number;
    details?: string;
  }) {
    super(params.message);
    this.name = 'HabitFlowApiError';
    this.code = params.code;
    this.status = params.status;
    this.retryAfter = params.retryAfter;
    this.details = params.details;
    this.retryable = RETRYABLE_CODES.has(params.code);
  }
}

export interface HabitFlowApiClientConfig {
  /** Direct generation is available for content routes when a user has supplied a key. */
  fallback?: {
    getKey: () => Promise<string | null>;
    generate: (request: {
      path: Exclude<IntelligenceRoute, '/api/ai/live-token'>;
      body: unknown;
      apiKey: string;
      responseSchema: z.core.JSONSchema.JSONSchema;
      signal: AbortSignal;
    }) => Promise<unknown>;
  };
  baseUrl: string;
  getAccessToken: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface ApiRequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 30_000;

function normalizeUrl(baseUrl: string, path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const trimmedBase = baseUrl.trim().replace(/\/+$/, '');
  return trimmedBase ? `${trimmedBase}${cleanPath}` : cleanPath;
}

function parseRetryAfter(response: Response, body: Record<string, unknown> | null): number | undefined {
  const headerVal = response.headers.get('retry-after');
  if (headerVal) {
    const asSeconds = Number(headerVal);
    if (Number.isFinite(asSeconds) && asSeconds >= 0) return Math.ceil(asSeconds);
  }
  const bodyRetry = body?.retryAfter;
  if (typeof bodyRetry === 'number' && Number.isFinite(bodyRetry) && bodyRetry >= 0) {
    return Math.ceil(bodyRetry);
  }
  return undefined;
}

function classifyHttpError(response: Response, body: Record<string, unknown> | null): HabitFlowApiError {
  const message =
    typeof body?.error === 'string' && body.error.trim()
      ? body.error.trim()
      : `Request failed with status ${response.status}`;
  const details = typeof body?.details === 'string' ? body.details : undefined;
  const retryAfter = parseRetryAfter(response, body);

  let code: HabitFlowApiErrorCode = 'SERVER_ERROR';
  if (response.status === 401) code = 'UNAUTHORIZED';
  else if (response.status === 429 || body?.isRateLimit === true) code = 'RATE_LIMITED';
  else if (response.status === 503 || body?.code === 'AI_UNAVAILABLE') code = 'AI_UNAVAILABLE';
  else if (response.status >= 400 && response.status < 500) code = 'BAD_REQUEST';

  return new HabitFlowApiError({ message, code, status: response.status, retryAfter, details });
}

function classifyNetworkError(err: unknown, timedOut: boolean): HabitFlowApiError {
  if (err instanceof HabitFlowApiError) return err;
  if (timedOut) return new HabitFlowApiError({ message: 'AI request timed out', code: 'TIMEOUT', status: 0 });
  const isAbort = err instanceof Error && err.name === 'AbortError';
  return new HabitFlowApiError({
    message: err instanceof Error ? err.message : 'Network request failed',
    code: isAbort ? 'TIMEOUT' : 'NETWORK_OFFLINE',
    status: 0,
  });
}

export function createHabitFlowApiClient(config: HabitFlowApiClientConfig) {
  const fetchFn = config.fetchImpl ?? globalThis.fetch;
  const defaultTimeout = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  async function withTimeout<T>(options: ApiRequestOptions | undefined, run: (signal: AbortSignal) => Promise<T>) {
    const controller = new AbortController();
    const external = options?.signal;
    let timedOut = false;
    const abort = () => controller.abort();
    external?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(() => {
      timedOut = true;
      abort();
    }, options?.timeoutMs ?? defaultTimeout);
    try {
      if (external?.aborted) throw new Error('Request cancelled');
      return await run(controller.signal);
    } catch (err) {
      if (external?.aborted) throw external.reason ?? err;
      throw classifyNetworkError(err, timedOut);
    } finally {
      clearTimeout(timer);
      external?.removeEventListener('abort', abort);
    }
  }

  async function postJson<TResponse = unknown, TBody = unknown>(
    path: string,
    body: TBody,
    options?: ApiRequestOptions
  ): Promise<TResponse> {
    const token = await config.getAccessToken();
    const route = Object.prototype.hasOwnProperty.call(responseSchemas, path) ? path as IntelligenceRoute : undefined;
    const schema = route && responseSchemas[route];
    const fallback = config.fallback;

    function validate(raw: unknown): TResponse {
      if (!schema) return raw as TResponse; // Custom routes retain the generic transport contract.
      const result = schema.safeParse(raw);
      if (!result.success) {
        throw new HabitFlowApiError({
          code: 'INVALID_RESPONSE', status: 200, message: `Invalid response from ${path}`,
          details: result.error.issues.map(issue => issue.path.join('.')).join(', '),
        });
      }
      return result.data as TResponse;
    }

    async function direct(apiKey: string) {
      if (!fallback || !route || route === '/api/ai/live-token') throw new Error('Unsupported direct route');
      return withTimeout(options, async signal => validate(await fallback.generate({
        apiKey, path: route, body, signal,
        responseSchema: z.toJSONSchema(responseSchemas[route], { unrepresentable: 'any' }),
      })));
    }

    const canGenerate = fallback && route && route !== '/api/ai/live-token';
    if (!token && canGenerate) {
      const key = await fallback.getKey();
      if (key) return direct(key);
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token?.trim()) headers.Authorization = `Bearer ${token.trim()}`;

    try {
      return await withTimeout(options, async signal => {
        const response = await fetchFn(normalizeUrl(config.baseUrl, path), {
          method: 'POST', headers, body: JSON.stringify(body), signal,
        });
        if (!response.ok) {
          const errorBody = await response.json().catch(() => null);
          throw classifyHttpError(response, errorBody);
        }
        let raw: unknown;
        try {
          raw = await response.json();
        } catch (err) {
          if (signal.aborted) throw err;
          throw new HabitFlowApiError({ code: 'INVALID_RESPONSE', status: response.status, message: 'Expected JSON response' });
        }
        return validate(raw);
      });
    } catch (err) {
      if (!options?.signal?.aborted && canGenerate && err instanceof HabitFlowApiError &&
          (err.code === 'UNAUTHORIZED' || err.status === 404 || err.code === 'NETWORK_OFFLINE' ||
           err.code === 'TIMEOUT' || err.code === 'AI_UNAVAILABLE' || err.code === 'SERVER_ERROR')) {
        const key = await fallback.getKey();
        if (key) return direct(key);
      }
      throw err;
    }
  }

  const request: <T>(path: IntelligenceRoute, body: unknown, options?: ApiRequestOptions) => Promise<T> = postJson;
  return {
    postJson,
    universalCapture: (payload: UniversalCaptureApiInput, options?: ApiRequestOptions) =>
      request<CaptureGraphResult>('/api/ai/universal-capture', payload, options),
    transcribeAudio: (payload: TranscribeAudioInput, options?: ApiRequestOptions) =>
      request<TranscribeAudioOutput>('/api/ai/transcribe-audio', payload, options),
    financeQa: (payload: FinanceQaInput, options?: ApiRequestOptions) =>
      request<FinanceQaOutput>('/api/ai/finance-qa', payload, options),
    coachBriefing: (payload: CoachBriefingInput, options?: ApiRequestOptions) =>
      request<CoachSwarmOutput>('/api/ai/coach', payload, options),
    weeklyReview: (payload: WeeklyReviewDigestInput, options?: ApiRequestOptions) =>
      request<WeeklyReviewOutput>('/api/ai/weekly-review', payload, options),
    weeklyWrappedNarration: (payload: WeeklyWrappedNarrationInput, options?: ApiRequestOptions) =>
      request<WeeklyWrappedNarrationOutput>('/api/ai/weekly-wrapped', payload, options),
    getWeeklyWrappedNarration: (payload: WeeklyWrappedNarrationInput, options?: ApiRequestOptions) =>
      request<WeeklyWrappedNarrationOutput>('/api/ai/weekly-wrapped', payload, options),
    scanReceipt: (payload: ScanReceiptInput, options?: ApiRequestOptions) =>
      request<ScanReceiptOutput>('/api/ai/scan-receipt', payload, options),
    parseExpense: (payload: ExpenseParseInput, options?: ApiRequestOptions) =>
      request<ParseExpenseApiResponse>('/api/ai/parse-expense', payload, options),
    analyzeGoal: (payload: SmartGoalAnalysisInput, options?: ApiRequestOptions) =>
      request<SmartGoalAnalysisOutput>('/api/ai/analyze-goal', payload, options),
    generateMilestones: (payload: MilestoneGenerationInput, options?: ApiRequestOptions) =>
      request<MilestoneGenerationOutput>('/api/ai/generate-milestones', payload, options),
    generateSubtasks: (payload: SubtaskGenerationInput, options?: ApiRequestOptions) =>
      request<SubtaskGenerationOutput>('/api/ai/generate-subtasks', payload, options),
    prioritizeTask: (payload: TaskPriorityInput, options?: ApiRequestOptions) =>
      request<TaskPriorityOutput>('/api/ai/prioritize-task', payload, options),
    recommendHabits: (payload: HabitRecommendationInput, options?: ApiRequestOptions) =>
      request<HabitRecommendationOutput>('/api/ai/recommend-habits', payload, options),
    suggestHabitStacks: (payload: HabitStackingInput, options?: ApiRequestOptions) =>
      request<HabitStackingOutput>('/api/ai/suggest-habit-stacks', payload, options),
    generateHabitDescription: (payload: HabitDescriptionInput, options?: ApiRequestOptions) =>
      request<HabitDescriptionOutput>('/api/ai/generate-habit-description', payload, options),
    personalizeQuote: (payload: QuotePersonalizationInput, options?: ApiRequestOptions) =>
      request<QuotePersonalizationOutput>('/api/ai/personalize-quote', payload, options),
    createLiveToken: (payload?: { model?: string }, options?: ApiRequestOptions) =>
      request<LiveTokenResponse>('/api/ai/live-token', payload ?? {}, options),
  };
}

export type HabitFlowApiClient = ReturnType<typeof createHabitFlowApiClient>;
