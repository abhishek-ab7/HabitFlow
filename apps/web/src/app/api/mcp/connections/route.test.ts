import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from './route';

const { from, getUser, isConfigured } = vi.hoisted(() => ({
  from: vi.fn(),
  getUser: vi.fn(),
  isConfigured: vi.fn(),
}));

vi.mock('@/lib/mcp/supabase-admin', () => ({ getSupabaseAdmin: () => ({ from }) }));
vi.mock('@/lib/supabase/mock-client', () => ({ isSupabaseConfigured: isConfigured }));
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({ auth: { getUser } }),
}));

function post(body = '{"action":"revoke_app","clientId":"example"}') {
  return POST(new NextRequest('http://localhost/api/mcp/connections', { method: 'POST', body }));
}

describe('MCP connections management', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    isConfigured.mockReturnValue(true);
    getUser.mockResolvedValue({ data: { user: { id: 'verified-user' } }, error: null });
  });

  it('keeps the cloud connection manager unavailable in demo mode', async () => {
    isConfigured.mockReturnValue(false);

    expect((await GET()).status).toBe(401);
    expect(getUser).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });

  it('requires a verified user for reads and revocations', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: new Error('No verified user') });

    expect((await GET()).status).toBe(401);
    expect((await post()).status).toBe(401);
    expect(from).not.toHaveBeenCalled();
  });

  it('rejects a malformed revoke request before a database write', async () => {
    expect((await post('{')).status).toBe(400);
    expect((await post('{"action":"revoke_app","clientId":42}')).status).toBe(400);
    expect(from).not.toHaveBeenCalled();
  });

  it('scopes a revoke to the verified account and returns database failures', async () => {
    const is = vi.fn().mockResolvedValue({ error: new Error('Update failed') });
    const eq = vi.fn().mockReturnValue({ eq: undefined, is });
    eq.mockReturnValue({ eq, is });
    const update = vi.fn().mockReturnValue({ eq });
    from.mockReturnValue({ update });

    const failed = await post();
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ error: 'revoke_failed' });
    expect(eq.mock.calls).toEqual([['user_id', 'verified-user'], ['client_id', 'example']]);
    expect(is).toHaveBeenCalledWith('revoked_at', null);

    is.mockResolvedValue({ error: null });
    expect((await post()).status).toBe(200);
  });
});
