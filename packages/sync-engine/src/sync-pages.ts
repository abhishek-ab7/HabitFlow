import type { KeyValueStorageAdapter } from '@habitflow/core';

const PAGE_SIZE = 250;
const CURSOR_TABLES = ['habits', 'completions', 'goals', 'tasks', 'milestones', 'mood_logs', 'sync_deletions'];

type SyncPageQuery = PromiseLike<{ data: unknown; error: { message: string } | null }> & {
  eq(column: string, value: string): SyncPageQuery;
  gt(column: string, value: number): SyncPageQuery;
  order(column: string, options: { ascending: boolean }): SyncPageQuery;
  limit(count: number): SyncPageQuery;
};

export type SyncQuerySource = { from(table: never): unknown };

function keyFor(userId: string, table: string): string {
  return `habit_sync_cursor_v1_${userId}_${table}`;
}

export async function clearCoreSyncCursors(kv: KeyValueStorageAdapter, userId: string): Promise<void> {
  await Promise.all(CURSOR_TABLES.map((table) => kv.removeItem(keyFor(userId, table))));
}

export async function pullSyncPages<T extends { sync_revision: number }>(
  supabase: SyncQuerySource,
  kv: KeyValueStorageAdapter | undefined,
  userId: string,
  table: string,
  applyPage: (rows: T[]) => Promise<number>
): Promise<number> {
  const key = keyFor(userId, table);
  const stored = Number(await kv?.getItem(key));
  let cursor = Number.isSafeInteger(stored) && stored >= 0 ? stored : 0;
  let pulled = 0;

  for (;;) {
    const source = supabase.from(table as never) as { select(columns: string): SyncPageQuery };
    const { data, error } = await source.select('*').eq('user_id', userId)
      .gt('sync_revision', cursor).order('sync_revision', { ascending: true }).limit(PAGE_SIZE);
    if (error) throw new Error(`[${table} Pull Failure]: ${error.message}`);
    const rows = (data ?? []) as T[];
    if (rows.length === 0) return pulled;

    const next = rows.at(-1)?.sync_revision;
    if (next === undefined || !Number.isSafeInteger(next) || next <= cursor) {
      throw new Error(`[${table} Pull Failure]: invalid server sync revision`);
    }

    pulled += await applyPage(rows);
    await kv?.setItem(key, String(next));
    cursor = next;
  }
}

export function sameLocalRevision(
  sent: { generationCounter?: number; userId?: unknown },
  current: { generationCounter?: number; userId?: unknown } | undefined,
): boolean {
  return Boolean(current && current.userId === sent.userId
    && current.generationCounter === sent.generationCounter);
}
