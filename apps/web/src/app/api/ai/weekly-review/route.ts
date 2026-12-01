import { NextRequest, NextResponse } from 'next/server';
import {
  WeeklyReviewDigestInputSchema,
  runWeeklyReviewGraph,
} from '@/lib/ai/graphs/weekly-review';
import { authenticateApiRequest } from '@/lib/supabase/api-auth';

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateApiRequest(req, { limit: 15, windowMs: 60_000 });
    if (auth.error) return auth.error;

    const body = await req.json();
    const parsed = WeeklyReviewDigestInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid weekly review digest payload' }, { status: 400 });
    }

    const result = await runWeeklyReviewGraph(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    console.error('[WeeklyReview API] Error:', err);
    return NextResponse.json({ error: 'Unable to generate weekly review' }, { status: 400 });
  }
}
