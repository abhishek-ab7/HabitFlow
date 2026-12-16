import { HabitFlowApiError, type HabitFlowApiClientConfig } from '@habitflow/ai-contracts';
import * as SecureStore from 'expo-secure-store';

export const BYOK_GEMINI_KEY_STORAGE = 'habitflow_byok_gemini_key';
const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

let cachedKey: string | null | undefined;

export async function getByokGeminiKey(): Promise<string | null> {
  if (cachedKey !== undefined) return cachedKey;
  try {
    const raw = await SecureStore.getItemAsync(BYOK_GEMINI_KEY_STORAGE);
    cachedKey = raw?.trim() || null;
    return cachedKey;
  } catch {
    return null;
  }
}

export async function setByokGeminiKey(key: string): Promise<void> {
  const clean = key.trim();
  if (!clean) {
    await SecureStore.deleteItemAsync(BYOK_GEMINI_KEY_STORAGE);
    cachedKey = null;
    return;
  }
  await SecureStore.setItemAsync(BYOK_GEMINI_KEY_STORAGE, clean);
  cachedKey = clean;
}

interface GeminiPart {
  text?: string;
  inline_data?: { mime_type: string; data: string };
}

export function normalizeUniversalCaptureResponse(raw: unknown): Record<string, unknown> {
  const todayIso = new Date().toISOString().slice(0, 10);
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawItems = Array.isArray(obj.actions)
    ? obj.actions
    : Array.isArray(obj.drafts)
      ? obj.drafts
      : undefined;
  if (!rawItems) throw new Error('Missing capture actions');

  const actions = rawItems
    .map((item, idx) => {
      if (!item || typeof item !== 'object') throw new Error('Invalid capture action');
      const id = typeof item.id === 'string' && item.id ? item.id : `gemini-${Date.now()}-${idx}`;
      const date = typeof item.date === 'string' && item.date ? item.date : todayIso;
      const kind = String(item.kind ?? '').toLowerCase();

      if (kind === 'expense') {
        if (!Number.isFinite(Number(item.amount)) || Number(item.amount) <= 0) throw new Error('Invalid expense amount');
        const txType = item.txType === 'income' || item.txType === 'investment' ? item.txType : 'expense';
        return {
          id,
          kind: 'expense' as const,
          enabled: item.enabled !== false,
          title: String(item.title ?? 'Expense').trim() || 'Expense',
          amount: Number(item.amount ?? 0) || 0,
          txType,
          accountName: String(item.accountName ?? ''),
          categorySlug: String(item.categorySlug ?? item.categoryName ?? item.category ?? 'other').toLowerCase(),
          categoryName: String(item.categoryName ?? item.category ?? 'Other'),
          date,
          isJunkFood: Boolean(item.isJunkFood),
        };
      }

      if (kind === 'meal') {
        return {
          id,
          kind: 'meal' as const,
          enabled: item.enabled !== false,
          name: String(item.name ?? item.title ?? 'Meal').trim() || 'Meal',
          calories: Number(item.calories ?? 0) || 0,
          proteinG: Number(item.proteinG ?? 0) || 0,
          carbsG: Number(item.carbsG ?? 0) || 0,
          fatG: Number(item.fatG ?? 0) || 0,
          mealType: String(item.mealType ?? 'snack'),
          isJunk: Boolean(item.isJunk),
          date,
        };
      }

      if (kind === 'workout') {
        return {
          id,
          kind: 'workout' as const,
          enabled: item.enabled !== false,
          title: String(item.title ?? 'Workout').trim() || 'Workout',
          workoutType: String(item.workoutType ?? 'strength'),
          durationMinutes: Number(item.durationMinutes ?? 30) || 30,
          estimatedCaloriesBurned: Number(item.estimatedCaloriesBurned ?? 0) || 0,
          exercises: Array.isArray(item.exercises) ? item.exercises : [],
          date,
        };
      }

      if (kind === 'bio' || kind === 'water' || kind === 'steps') {
        const waterDeltaMl = Number(item.waterDeltaMl ?? item.waterMl ?? 0) || undefined;
        const stepsDelta = Number(item.stepsDelta ?? item.steps ?? 0) || undefined;
        return {
          id,
          kind: 'bio' as const,
          enabled: item.enabled !== false,
          date,
          waterDeltaMl,
          stepsDelta,
          sleepHours: typeof item.sleepHours === 'number' ? item.sleepHours : undefined,
          weightKg: typeof item.weightKg === 'number' ? item.weightKg : undefined,
          energyLevel: typeof item.energyLevel === 'number' ? item.energyLevel : undefined,
        };
      }

      if (kind === 'supplement') {
        return {
          id,
          kind: 'supplement' as const,
          enabled: item.enabled !== false,
          supplementName: String(item.supplementName ?? item.title ?? 'Supplement').trim() || 'Supplement',
          servings: Number(item.servings ?? 1) || 1,
          date,
        };
      }

      if (kind !== 'task') throw new Error('Unrecognized capture action');
      const priority = item.priority === 'low' || item.priority === 'high' ? item.priority : 'medium';
      return {
        id,
        kind: 'task' as const,
        enabled: item.enabled !== false,
        title: String(item.title ?? 'Task').trim() || 'Task',
        priority,
        dueDate: typeof item.dueDate === 'string' ? item.dueDate : undefined,
      };
    });

  return {
    actions,
    detectedDate: typeof obj.detectedDate === 'string' ? obj.detectedDate : todayIso,
    summary: typeof obj.summary === 'string' ? obj.summary : `Parsed ${actions.length} item(s)`,
    source: 'gemini',
    status: 'READY_TO_COMMIT',
    detectedDomains: [],
    overallConfidence: 0.85,
    ambiguities: [],
    duplicateWarnings: [],
  };
}

type DirectRequest = Parameters<NonNullable<HabitFlowApiClientConfig['fallback']>['generate']>[0];

export async function executeDirectGeminiFallback(
  { apiKey, path, signal, body, responseSchema }: DirectRequest,
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<unknown> {
  const input = (body ?? {}) as Record<string, unknown>;
  const { audioBase64, images, ...context } = input;
  const parts: GeminiPart[] = [{
    text: `Perform HabitFlow's ${path.split('/').pop()} operation. Return JSON matching this schema: ${JSON.stringify(responseSchema)}. Context: ${JSON.stringify(context)}`,
  }];
  if (path === '/api/ai/transcribe-audio' && typeof audioBase64 === 'string') {
    parts.push({ inline_data: { mime_type: String(input.mimeType), data: audioBase64 } });
  }
  if (path === '/api/ai/scan-receipt' && Array.isArray(images)) {
    for (const image of images) {
      parts.push({ inline_data: { mime_type: image.mimeType, data: image.data } });
    }
  }

  const res = await fetchImpl(GEMINI_ENDPOINT, {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.3 },
    }),
  });
  if (!res.ok) {
    throw new HabitFlowApiError({
      code: res.status === 429 ? 'RATE_LIMITED' : res.status === 401 || res.status === 403 ? 'UNAUTHORIZED' : 'AI_UNAVAILABLE',
      status: res.status, message: `Direct Gemini request failed (${res.status})`,
    });
  }
  try {
    const payload = await res.json();
    const content = payload.candidates[0].content.parts.map((part: GeminiPart) => part.text ?? '').join('');
    const result: unknown = JSON.parse(content.trim().replace(/^```json\s*/i, '').replace(/```$/i, ''));
    if (path === '/api/ai/universal-capture' && result && typeof result === 'object' &&
        'drafts' in result && Array.isArray(result.drafts) && !('actions' in result)) {
      return normalizeUniversalCaptureResponse(result);
    }
    return result;
  } catch (err) {
    if (signal.aborted) throw err;
    throw new HabitFlowApiError({ code: 'INVALID_RESPONSE', status: res.status, message: 'Invalid JSON from Gemini' });
  }
}
