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
        text: `Parse this Hinglish/English life log into JSON: {"summary":string,"drafts":[{"kind":"expense"|"meal"|"water"|"steps"|"task"|"habit","title":string,"amount":number,"calories":number,"waterMl":number,"steps":number,"category":string}]}. Input: ${JSON.stringify(body)}`,
      },
    ];
  }

  return [
    {
      text: `Respond with valid JSON appropriate for endpoint ${path}. Input: ${JSON.stringify(body)}`,
    },
  ];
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
  return callGeminiJson<TResponse>(apiKey, parts, fetchImpl);
}
