import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { rateLimit, rateLimitResponse, type RateLimitConfig } from '@/lib/security/rate-limit';
import { isSupabaseConfigured } from './mock-client';
import { createServerSupabaseClient } from './server';
import type { Database } from './types';

const DEFAULT_API_RATE_LIMIT: RateLimitConfig = { limit: 25, windowMs: 60_000 };

export type ApiSupabaseClient =
  | SupabaseClient<Database>
  | Awaited<ReturnType<typeof createServerSupabaseClient>>;

export type ApiAuthResult =
  | { supabase: ApiSupabaseClient; user: User; error: null }
  | { supabase: null; user: null; error: Response };

export function extractBearerJwt(req: NextRequest): string | null {
  const header = req.headers.get('authorization')?.trim();
  if (!header) return null;
  const spaceIndex = header.indexOf(' ');
  if (spaceIndex === -1) return null;
  const scheme = header.slice(0, spaceIndex);
  const token = header.slice(spaceIndex + 1).trim();
  return scheme.toLowerCase() === 'bearer' && token.length > 0 ? token : null;
}

function unauthorizedResult(): ApiAuthResult {
  return {
    supabase: null,
    user: null,
    error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
  };
}

async function resolveAuthenticatedClient(
  bearerToken: string | null
): Promise<{ supabase: ApiSupabaseClient; user: User } | null> {
  if (bearerToken) {
    if (!isSupabaseConfigured()) return null;

    const supabase = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${bearerToken}` } },
      }
    );

    const { data, error } = await supabase.auth.getUser(bearerToken);
    if (error || !data?.user) return null;
    return { supabase, user: data.user };
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user) return null;
  return { supabase, user: data.user };
}

export async function authenticateApiRequest(
  req: NextRequest,
  limitConfig: RateLimitConfig = DEFAULT_API_RATE_LIMIT
): Promise<ApiAuthResult> {
  const resolved = await resolveAuthenticatedClient(extractBearerJwt(req));
  if (!resolved) return unauthorizedResult();

  const rl = await rateLimit(req, limitConfig);
  if (!rl.success) {
    return { supabase: null, user: null, error: rateLimitResponse(rl.retryAfter) };
  }

  return { supabase: resolved.supabase, user: resolved.user, error: null };
}
