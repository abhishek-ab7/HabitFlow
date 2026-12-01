import { NextRequest, NextResponse } from 'next/server';
import { getCachedResponse, setCachedResponse } from '@/lib/ai/cache';
import { runCoachSwarmGraph } from '@/lib/ai/graphs/coach-swarm-graph';
import type { CoachSwarmOutput } from '@/lib/ai/graphs/coach-swarm-types';
import type { CoachBriefingInput } from '@/lib/ai/types';
import { getIstIsoDate } from '@/lib/mcp/config';
import { loadUserExternalMcpSnippets } from '@/lib/mcp/outbound-client';
import { authenticateApiRequest, type ApiSupabaseClient } from '@/lib/supabase/api-auth';

const COACH_CACHE_TTL_SECONDS = 6 * 60 * 60;

function isRateLimitMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return message.includes('429') || lower.includes('quota') || lower.includes('rate limit');
}

function buildCoachErrorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : 'Unknown error';
  const isRateLimit = isRateLimitMessage(message);
  console.error('[AI Coach Route Error]:', error);
  return NextResponse.json(
    {
      error: isRateLimit ? 'Daily AI quota exceeded. Try again later.' : 'AI Coach error',
      details: message,
      isRateLimit,
    },
    { status: isRateLimit ? 429 : 500 }
  );
}

async function parseCoachRequestBody(req: NextRequest): Promise<CoachBriefingInput | null> {
  try {
    return (await req.json()) || ({} as CoachBriefingInput);
  } catch {
    return null;
  }
}

function getCoachCacheKey(params: { userId: string; todayIst: string; mode?: string }): string {
  return `coach:${params.userId}:${params.todayIst}:${params.mode || 'briefing'}`;
}

function buildNormalizedCoachInput(params: {
  userId: string;
  todayIst: string;
  body: CoachBriefingInput;
}): CoachBriefingInput {
  const { userId, todayIst, body } = params;
  return {
    userData: {
      userName: body.userData?.userName,
      level: body.userData?.level,
      xp: body.userData?.xp,
      userId,
    },
    context: { ...(body.context || {}), todayIso: todayIst },
    forceRefresh: body.forceRefresh,
  };
}

async function handleCoachBriefing(params: {
  supabase: ApiSupabaseClient;
  userId: string;
  body: CoachBriefingInput;
}) {
  const { supabase, userId, body } = params;
  const todayIst = getIstIsoDate();
  const cacheKey = getCoachCacheKey({ userId, todayIst, mode: body.context?.mode });

  if (!body.forceRefresh) {
    const cached = await getCachedResponse<CoachSwarmOutput>(cacheKey);
    if (cached) return NextResponse.json(cached);
  }

  const normalizedInput = buildNormalizedCoachInput({ userId, todayIst, body });
  const externalSnippets = await loadUserExternalMcpSnippets(supabase, userId);
  if (externalSnippets.length > 0) {
    const existingInsights = normalizedInput.context?.crossDomainInsights;
    normalizedInput.context = {
      ...(normalizedInput.context || {}),
      crossDomainInsights: {
        ...(existingInsights || {}),
        alerts: [
          ...(existingInsights?.alerts || []),
          ...externalSnippets.slice(0, 2).map((s) => ({ title: s, description: 'External read-only MCP context' })),
        ],
      },
    };
  }
  const output = await runCoachSwarmGraph(normalizedInput, todayIst);
  await setCachedResponse(cacheKey, output, COACH_CACHE_TTL_SECONDS);
  return NextResponse.json(output);
}

async function authorizeCoachRequest(req: NextRequest) {
  const auth = await authenticateApiRequest(req, { limit: 20, windowMs: 60_000 });
  if (auth.error) return { error: auth.error };

  if (process.env.NEXT_PUBLIC_ENABLE_AI_FEATURES !== 'true') {
    return { error: NextResponse.json({ error: 'AI features are currently disabled' }, { status: 503 }) };
  }

  const body = await parseCoachRequestBody(req);
  if (!body) return { error: NextResponse.json({ error: 'Invalid request body' }, { status: 400 }) };

  return { supabase: auth.supabase, userId: auth.user.id, body };
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeCoachRequest(req);
    if (auth.error) return auth.error;
    return await handleCoachBriefing({ supabase: auth.supabase, userId: auth.userId, body: auth.body });
  } catch (error: unknown) {
    return buildCoachErrorResponse(error);
  }
}
