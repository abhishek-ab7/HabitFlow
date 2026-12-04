import { describe, expect, it, vi } from 'vitest';
import { createKvDeletionJournal, pushPendingDeletions } from '../permanent-deletions';
import { pullSyncPages, sameLocalRevision } from '../sync-pages';
import { createMemoryKv, createMockSupabase } from './mock-supabase';

describe('durable sync', () => {
  it('resumes after the last successfully applied page', async () => {
    const { client, getRows } = createMockSupabase();
    const kv = createMemoryKv();
    getRows('habits').push(...Array.from({ length: 520 }, (_, id) => ({ id, user_id: 'alice' })));
    getRows('habits').push({ id: 'private', user_id: 'bob' });

    type Row = { id: number; sync_revision: number };
    const applied: number[] = [];
    const apply = (rows: Row[]) => {
      applied.push(...rows.map(({ id }) => id));
      return Promise.resolve(rows.length);
    };
    const interrupt = vi.fn(apply).mockImplementationOnce(apply).mockRejectedValueOnce(new Error('local write failed'));

    await expect(pullSyncPages(client, kv, 'alice', 'habits', interrupt)).rejects.toThrow('local write failed');
    expect(applied).toHaveLength(250);
    expect(await pullSyncPages(client, kv, 'alice', 'habits', apply)).toBe(270);
    expect(applied).toEqual(Array.from({ length: 520 }, (_, id) => id));
  });

  it('retains deletion intent across restart, failure, and account changes', async () => {
    const kv = createMemoryKv();
    const deletion = { table: 'tasks', id: 'item' } as const;
    await createKvDeletionJournal(kv).add('alice', [deletion, deletion]);
    const restarted = createKvDeletionJournal(kv);
    const rpc = vi.fn().mockResolvedValueOnce({ error: { message: 'offline' } }).mockResolvedValue({ error: null });
    const client = { rpc, from: vi.fn() };

    expect(await restarted.list('bob')).toEqual([]);
    await expect(pushPendingDeletions(restarted, client, 'alice', () => true)).rejects.toThrow('offline');
    expect(await restarted.list('alice')).toEqual([deletion]);
    expect(await pushPendingDeletions(restarted, client, 'alice', () => false)).toBe(0);
    expect(await pushPendingDeletions(restarted, client, 'alice', () => true)).toBe(1);
    expect(rpc).toHaveBeenLastCalledWith('delete_sync_record', { record_table: 'tasks', record_id: 'item', account_id: 'alice' });
    expect(await restarted.list('alice')).toEqual([]);
  });

  it('does not acknowledge a different generation or account', () => {
    const sent = { generationCounter: 2, userId: 'alice' };
    expect(sameLocalRevision(sent, { ...sent })).toBe(true);
    expect(sameLocalRevision(sent, { ...sent, generationCounter: 3 })).toBe(false);
    expect(sameLocalRevision(sent, { ...sent, userId: 'bob' })).toBe(false);
  });
});
