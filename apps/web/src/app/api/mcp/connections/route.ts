import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/mock-client';
import { getSupabaseAdmin } from '@/lib/mcp/supabase-admin';
import { MCP_ENDPOINT } from '@/lib/mcp/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function getVerifiedUserId(): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createServerSupabaseClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  return error ? null : user?.id ?? null;
}

export async function GET() {
  const userId = await getVerifiedUserId();
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const admin = getSupabaseAdmin();

  const [auditResult, tokensResult] = await Promise.all([
    admin
      .from('mcp_audit_logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(25),
    admin
      .from('mcp_oauth_tokens')
      .select('client_id, scopes, created_at, expires_at, revoked_at')
      .eq('user_id', userId)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: true }),
  ]);

  if (auditResult.error || tokensResult.error) {
    return NextResponse.json({ error: 'connections_load_failed' }, { status: 500 });
  }

  // Aggregate tokens by client_id
  const clientMap = new Map<string, { clientId: string; scopes: string[]; firstConnectedAt: string }>();
  for (const t of tokensResult.data ?? []) {
    if (!clientMap.has(t.client_id)) {
      clientMap.set(t.client_id, {
        clientId: t.client_id,
        scopes: t.scopes || [],
        firstConnectedAt: t.created_at,
      });
    }
  }

  return NextResponse.json({
    endpointUrl: MCP_ENDPOINT,
    userId,
    auditLogs: auditResult.data ?? [],
    connectedApps: Array.from(clientMap.values()),
  });
}

export async function POST(request: NextRequest) {
  const userId = await getVerifiedUserId();
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const body: { action?: unknown; clientId?: unknown } | null = await request.json().catch(() => null);
  const clientId = typeof body?.clientId === 'string' ? body.clientId.trim() : '';
  if (body?.action !== 'revoke_app' || !clientId) {
    return NextResponse.json({ error: 'invalid_action' }, { status: 400 });
  }

  const { error } = await getSupabaseAdmin()
    .from('mcp_oauth_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('client_id', clientId)
    .is('revoked_at', null);

  if (error) {
    return NextResponse.json({ error: 'revoke_failed' }, { status: 500 });
  }

  return NextResponse.json({ success: true, message: `Access for ${clientId} revoked.` });
}
