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

export type HabitFlowApiErrorCode =
  | 'UNAUTHORIZED'
  | 'RATE_LIMITED'
  | 'AI_UNAVAILABLE'
  | 'NETWORK_OFFLINE'
  | 'TIMEOUT'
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

  async function postJson<TResponse, TBody = unknown>(
    path: string,
    body: TBody,
    options?: ApiRequestOptions
  ): Promise<TResponse> {
    const url = normalizeUrl(config.baseUrl, path);
    const token = await config.getAccessToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token && token.trim()) {
      headers.Authorization = `Bearer ${token.trim()}`;
    }

    const controller = new AbortController();
    let timedOut = false;
    const timeoutMs = options?.timeoutMs ?? defaultTimeout;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const onExternalAbort = () => controller.abort();
    options?.signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const response = await fetchFn(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      const parsed = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      if (!response.ok) {
        throw classifyHttpError(response, parsed);
      }
      return parsed as TResponse;
    } catch (err) {
      throw classifyNetworkError(err, timedOut);
    } finally {
      clearTimeout(timer);
      options?.signal?.removeEventListener('abort', onExternalAbort);
    }
  }

  return {
    postJson,
    universalCapture: (payload: UniversalCaptureApiInput, options?: ApiRequestOptions) =>
      postJson<CaptureGraphResult>('/api/ai/universal-capture', payload, options),
    transcribeAudio: (payload: TranscribeAudioInput, options?: ApiRequestOptions) =>
      postJson<TranscribeAudioOutput>('/api/ai/transcribe-audio', payload, options),
    financeQa: (payload: FinanceQaInput, options?: ApiRequestOptions) =>
      postJson<FinanceQaOutput>('/api/ai/finance-qa', payload, options),
    coachBriefing: (payload: CoachBriefingInput, options?: ApiRequestOptions) =>
      postJson<CoachSwarmOutput>('/api/ai/coach', payload, options),
    weeklyReview: (payload: WeeklyReviewDigestInput, options?: ApiRequestOptions) =>
      postJson<WeeklyReviewOutput>('/api/ai/weekly-review', payload, options),
    scanReceipt: (payload: ScanReceiptInput, options?: ApiRequestOptions) =>
      postJson<ScanReceiptOutput>('/api/ai/scan-receipt', payload, options),
    parseExpense: (payload: ExpenseParseInput, options?: ApiRequestOptions) =>
      postJson<ParseExpenseApiResponse>('/api/ai/parse-expense', payload, options),
    analyzeGoal: (payload: SmartGoalAnalysisInput, options?: ApiRequestOptions) =>
      postJson<SmartGoalAnalysisOutput>('/api/ai/analyze-goal', payload, options),
    generateMilestones: (payload: MilestoneGenerationInput, options?: ApiRequestOptions) =>
      postJson<MilestoneGenerationOutput>('/api/ai/generate-milestones', payload, options),
    generateSubtasks: (payload: SubtaskGenerationInput, options?: ApiRequestOptions) =>
      postJson<SubtaskGenerationOutput>('/api/ai/generate-subtasks', payload, options),
    prioritizeTask: (payload: TaskPriorityInput, options?: ApiRequestOptions) =>
      postJson<TaskPriorityOutput>('/api/ai/prioritize-task', payload, options),
    recommendHabits: (payload: HabitRecommendationInput, options?: ApiRequestOptions) =>
      postJson<HabitRecommendationOutput>('/api/ai/recommend-habits', payload, options),
    suggestHabitStacks: (payload: HabitStackingInput, options?: ApiRequestOptions) =>
      postJson<HabitStackingOutput>('/api/ai/suggest-habit-stacks', payload, options),
    generateHabitDescription: (payload: HabitDescriptionInput, options?: ApiRequestOptions) =>
      postJson<HabitDescriptionOutput>('/api/ai/generate-habit-description', payload, options),
    personalizeQuote: (payload: QuotePersonalizationInput, options?: ApiRequestOptions) =>
      postJson<QuotePersonalizationOutput>('/api/ai/personalize-quote', payload, options),
    createLiveToken: (payload?: { model?: string }, options?: ApiRequestOptions) =>
      postJson<LiveTokenResponse>('/api/ai/live-token', payload ?? {}, options),
  };
}

export type HabitFlowApiClient = ReturnType<typeof createHabitFlowApiClient>;
