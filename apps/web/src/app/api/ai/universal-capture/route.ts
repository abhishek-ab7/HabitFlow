import { NextRequest, NextResponse } from 'next/server';
import { getIstIsoDate } from '@/lib/mcp/config';
import { authenticateApiRequest } from '@/lib/supabase/api-auth';
import type { UniversalParserContext } from '@/lib/quick-capture/universal-parser';
import {
  RecentTransactionRefSchema,
  type RecentTransactionRef,
} from '@/lib/ai/graphs/capture-state';
import { runUniversalCaptureGraph } from '@/lib/ai/graphs/universal-capture';

const asArray = <T,>(val: unknown): T[] => (Array.isArray(val) ? val : []);

function buildContextFromBody(body: Record<string, unknown>, todayIso: string): UniversalParserContext {
  return {
    todayIso,
    accounts: asArray(body?.accounts),
    categories: asArray(body?.categories),
    mealTemplates: asArray(body?.mealTemplates),
    supplements: asArray(body?.supplements),
  };
}

function parseRecentTransactions(val: unknown): RecentTransactionRef[] {
  if (!Array.isArray(val)) return [];
  const out: RecentTransactionRef[] = [];
  for (const item of val.slice(0, 50)) {
    const parsed = RecentTransactionRefSchema.safeParse(item);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateApiRequest(req, { limit: 25, windowMs: 60_000 });
    if (auth.error) return auth.error;

    const body = (await req.json()) as Record<string, unknown>;
    const rawText = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!rawText) return NextResponse.json({ error: 'Capture text is required' }, { status: 400 });

    const todayIso = getIstIsoDate();
    const result = await runUniversalCaptureGraph({
      rawText,
      todayIso,
      context: buildContextFromBody(body, todayIso),
      recentTransactions: parseRecentTransactions(body?.recentTransactions),
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error('[UniversalCapture API] Error:', err);
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
