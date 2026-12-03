import { NextRequest, NextResponse } from 'next/server';
import {
  DEFAULT_GEMINI_LIVE_MODEL,
  type LiveTokenResponse,
} from '@habitflow/ai-contracts';
import { resolveGeminiApiKey } from '@/lib/ai/gemini-server';
import { authenticateApiRequest } from '@/lib/supabase/api-auth';

const GEMINI_AUTH_TOKENS_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/auth_tokens';
const SESSION_TTL_MS = 30 * 60 * 1000;
const NEW_SESSION_WINDOW_MS = 2 * 60 * 1000;

function normalizeLiveModel(rawModel?: unknown): string {
  if (typeof rawModel !== 'string') return DEFAULT_GEMINI_LIVE_MODEL;
  const trimmed = rawModel.trim();
  if (!trimmed) return DEFAULT_GEMINI_LIVE_MODEL;
  return trimmed.startsWith('models/') ? trimmed : `models/${trimmed}`;
}

async function parseOptionalModel(req: NextRequest): Promise<string> {
  try {
    const body = (await req.json()) as { model?: unknown } | null;
    return normalizeLiveModel(body?.model);
  } catch {
    return DEFAULT_GEMINI_LIVE_MODEL;
  }
}

export async function POST(req: NextRequest) {
  const auth = await authenticateApiRequest(req, { limit: 15, windowMs: 60_000 });
  if (auth.error) return auth.error;

  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    return NextResponse.json(
      { error: 'Gemini API key is not configured on the server.' },
      { status: 503 }
    );
  }

  const model = await parseOptionalModel(req);
  const now = Date.now();
  const expireTime = new Date(now + SESSION_TTL_MS).toISOString();
  const newSessionExpireTime = new Date(now + NEW_SESSION_WINDOW_MS).toISOString();

  try {
    const upstreamUrl = `${GEMINI_AUTH_TOKENS_ENDPOINT}?key=${encodeURIComponent(apiKey)}`;
    const upstreamRes = await fetch(upstreamUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uses: 1,
        expireTime,
        newSessionExpireTime,
        liveConnectConstraints: {
          model,
          config: {
            responseModalities: ['AUDIO'],
          },
        },
      }),
    });

    if (!upstreamRes.ok) {
      const details = await upstreamRes.text().catch(() => '');
      console.error('[AI Live Token Route] Upstream error:', upstreamRes.status, details);
      return NextResponse.json(
        {
          error: 'Failed to mint Gemini Live ephemeral token.',
          details: details.slice(0, 300) || `HTTP ${upstreamRes.status}`,
        },
        { status: 502 }
      );
    }

    const data = (await upstreamRes.json()) as { name?: string };
    if (typeof data?.name !== 'string' || !data.name.trim()) {
      return NextResponse.json(
        { error: 'Gemini Live token response did not include a token name.' },
        { status: 502 }
      );
    }

    const responsePayload: LiveTokenResponse = {
      token: data.name,
      model,
      expiresAt: expireTime,
    };

    return NextResponse.json(responsePayload, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('[AI Live Token Route Error]:', error);
    return NextResponse.json(
      { error: 'Unable to mint Gemini Live token.', details: message },
      { status: 500 }
    );
  }
}
