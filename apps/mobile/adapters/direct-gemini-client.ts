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
    cachedKey = null;
    await SecureStore.deleteItemAsync(BYOK_GEMINI_KEY_STORAGE);
    return;
  }
  cachedKey = clean;
  await SecureStore.setItemAsync(BYOK_GEMINI_KEY_STORAGE, clean);
}

interface GeminiPart {
  text?: string;
  inline_data?: { mime_type: string; data: string };
}

async function callGeminiJson<T>(
  apiKey: string,
  parts: GeminiPart[],
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<T> {
  const res = await fetchImpl(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.3 },
    }),
  });

  const payload = (await res.json().catch(() => null)) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    error?: { message?: string };
  } | null;

  if (!res.ok) {
    throw new Error(payload?.error?.message || `Gemini API error (${res.status})`);
  }

  const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response');
  }
  const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleanJson) as T;
}

function buildPromptForRoute(path: string, body: Record<string, unknown>): GeminiPart[] {
  if (path === '/api/ai/transcribe-audio') {
    const audioBase64 = String(body.audioBase64 ?? '');
    const mimeType = String(body.mimeType ?? 'audio/mp4');
    return [
      {
        text: 'Transcribe this personal life log (expenses, meals, workouts, water, steps, tasks) into clean plain text. Return JSON: {"transcript":"..."}.',
      },
      { inline_data: { mime_type: mimeType, data: audioBase64 } },
    ];
  }

  if (path === '/api/ai/scan-receipt') {
    const imageBase64 = String(body.imageBase64 ?? '');
    const mimeType = String(body.mimeType ?? 'image/jpeg');
    return [
      {
        text: 'Extract Indian receipt details as JSON: {"title":string,"amount":number,"date":"YYYY-MM-DD","merchant":string,"category":string,"confidence":number}.',
      },
      { inline_data: { mime_type: mimeType, data: imageBase64 } },
    ];
  }

  if (path === '/api/ai/coach') {
    return [
      {
        text: `You are HabitFlow Coach. Return concise JSON matching: {"greeting":string,"focus":string,"energyTip":string,"insight":string,"actionPlan":string[],"quote":string}. Context: ${JSON.stringify(body)}`,
      },
    ];
  }

  if (path === '/api/ai/finance-qa') {
    return [
      {
        text: `You are HabitFlow Personal Finance Advisor (INR ₹). Answer concisely in JSON: {"answer":string,"highlights":string[],"followUps":string[]}. Input: ${JSON.stringify(body)}`,
      },
    ];
  }

  if (path === '/api/ai/parse-expense') {
    return [
      {
        text: `Parse this expense/income text into JSON: {"success":true,"parsed":{"title":string,"amount":number,"type":"expense"|"income","category":string,"merchant":string,"date":"YYYY-MM-DD"}}. Input: ${JSON.stringify(body)}`,
      },
    ];
  }

  if (path === '/api/ai/universal-capture') {
    return [
      {
        text: `Parse this Hinglish/English life log into JSON matching: {"summary":string,"actions":[{"kind":"expense","title":string,"amount":number,"txType":"expense"|"income","categoryName":string,"accountName":string,"isJunkFood":boolean},{"kind":"meal","name":string,"calories":number,"proteinG":number,"carbsG":number,"fatG":number,"mealType":"breakfast"|"lunch"|"dinner"|"snack","isJunk":boolean},{"kind":"workout","title":string,"workoutType":string,"durationMinutes":number,"estimatedCaloriesBurned":number},{"kind":"bio","waterDeltaMl":number,"stepsDelta":number,"sleepHours":number,"weightKg":number},{"kind":"supplement","supplementName":string,"servings":number},{"kind":"task","title":string,"priority":"low"|"medium"|"high","dueDate":"YYYY-MM-DD"}]}. Only include actions actually mentioned in the text. Input: ${JSON.stringify(body)}`,
      },
    ];
  }

  return [
    {
      text: `Respond with valid JSON appropriate for endpoint ${path}. Input: ${JSON.stringify(body)}`,
    },
  ];
}

export function normalizeUniversalCaptureResponse(raw: unknown): Record<string, unknown> {
  const todayIso = new Date().toISOString().slice(0, 10);
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawItems = Array.isArray(obj.actions)
    ? obj.actions
    : Array.isArray(obj.drafts)
      ? obj.drafts
      : [];

  const actions = rawItems
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const id = typeof item.id === 'string' && item.id ? item.id : `gemini-${Date.now()}-${idx}`;
      const date = typeof item.date === 'string' && item.date ? item.date : todayIso;
      const kind = String(item.kind ?? '').toLowerCase();

      if (kind === 'expense') {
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

export async function executeDirectGeminiFallback<TResponse>(
  path: string,
  body: unknown,
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<TResponse> {
  const apiKey = await getByokGeminiKey();
  if (!apiKey) {
    throw new Error(
      'Cloud AI unavailable (401/Offline). Add your Gemini API key in Settings -> AI Provider.'
    );
  }
  const parts = buildPromptForRoute(path, (body ?? {}) as Record<string, unknown>);
  const raw = await callGeminiJson<unknown>(apiKey, parts, fetchImpl);
  if (path === '/api/ai/universal-capture') {
    return normalizeUniversalCaptureResponse(raw) as unknown as TResponse;
  }
  return raw as TResponse;
}
