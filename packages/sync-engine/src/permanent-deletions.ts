import type { KeyValueStorageAdapter } from '@habitflow/core';
import type { LocalDatabaseAdapter } from '@habitflow/storage';
import { pullSyncPages, type SyncQuerySource } from './sync-pages';

export type PermanentDeleteTable = 'habits' | 'tasks' | 'goals';

export interface PermanentDeletion {
  table: PermanentDeleteTable;
  id: string;
}

export interface DeletionJournal {
  list(userId: string): Promise<PermanentDeletion[]>;
  add(userId: string, deletions: PermanentDeletion[]): Promise<void>;
  remove(userId: string, deletion: PermanentDeletion): Promise<void>;
}

interface DeletionRow {
  entity_table: PermanentDeleteTable;
  entity_id: string;
  sync_revision: number;
}

type DeletionClient = SyncQuerySource & {
  rpc?(name: never, params: never): PromiseLike<{ error: { message: string } | null }>;
};

function deletionKey(deletion: PermanentDeletion): string {
  return `${deletion.table}:${deletion.id}`;
}

export function createKvDeletionJournal(kv: KeyValueStorageAdapter): DeletionJournal {
  let writes = Promise.resolve();
  const key = (userId: string) => `habit_sync_deletions_v1_${userId}`;
  const read = async (userId: string): Promise<PermanentDeletion[]> => {
    const raw = await kv.getItem(key(userId));
    return raw ? JSON.parse(raw) as PermanentDeletion[] : [];
  };
  const write = (userId: string, change: (records: PermanentDeletion[]) => PermanentDeletion[]) => {
    const next = writes.then(async () => {
      const records = change(await read(userId));
      await kv.setItem(key(userId), JSON.stringify(records));
    });
    writes = next.catch(() => {});
    return next;
  };

  return {
    async list(userId) {
      await writes;
      return read(userId);
    },
    add(userId, deletions) {
      return write(userId, (records) =>
        Array.from(new Map([...records, ...deletions].map((d) => [deletionKey(d), d])).values()));
    },
    remove(userId, deletion) {
      return write(userId, (records) => records.filter((d) => deletionKey(d) !== deletionKey(deletion)));
    },
  };
}

export async function taskDeletionIds(db: LocalDatabaseAdapter, userId: string, rootId: string): Promise<string[]> {
  const byParent = new Map<unknown, string[]>();
  for (const task of await db.tasks.whereEquals('userId', userId)) {
    const children = byParent.get(task.parentTaskId) ?? [];
    children.push(task.id);
    byParent.set(task.parentTaskId, children);
  }
  const ids = new Set([rootId]);
  for (const id of ids) {
    for (const child of byParent.get(id) ?? []) ids.add(child);
  }
  return Array.from(ids);
}

export async function applyLocalPermanentDeletion(
  db: LocalDatabaseAdapter,
  userId: string,
  { table, id }: PermanentDeletion,
): Promise<void> {
  if (table === 'tasks') {
    await db.transaction(['tasks'], async () => {
      const ids = await taskDeletionIds(db, userId, id);
      const root = await db.tasks.get(id);
      if (root && root.userId !== userId) return;
      await db.tasks.bulkDelete(ids);
    });
    return;
  }

  const childTable = table === 'habits' ? 'completions' : 'milestones';
  const foreignKey = table === 'habits' ? 'habitId' : 'goalId';
  await db.transaction([table, childTable], async () => {
    const root = await db[table].get(id);
    if (root && root.userId !== userId) return;
    const children = (await db[childTable].whereEquals(foreignKey, id)).filter((c) => c.userId === userId);
    await db[childTable].bulkDelete(children.map((c) => c.id));
    await db[table].delete(id);
  });
}

export async function applyPendingDeletions(
  db: LocalDatabaseAdapter,
  journal: DeletionJournal,
  userId: string,
): Promise<void> {
  for (const deletion of await journal.list(userId)) {
    await applyLocalPermanentDeletion(db, userId, deletion);
  }
}

export async function pushPendingDeletions(
  journal: DeletionJournal,
  supabase: DeletionClient,
  userId: string,
  isCurrentUser: () => boolean,
): Promise<number> {
  let pushed = 0;
  const pending = await journal.list(userId);
  for (const deletion of pending) {
    if (!isCurrentUser()) break;
    if (!supabase.rpc) throw new Error('The server does not support permanent sync deletion');
    const { error } = await supabase.rpc('delete_sync_record' as never, {
      record_table: deletion.table, record_id: deletion.id, account_id: userId,
    } as never);
    if (error) throw new Error(`[Deletion sync]: ${error.message}`);
    await journal.remove(userId, deletion);
    pushed++;
  }
  return pushed;
}

export async function pullPermanentDeletions(
  db: LocalDatabaseAdapter,
  supabase: DeletionClient,
  kv: KeyValueStorageAdapter,
  userId: string,
): Promise<number> {
  return pullSyncPages<DeletionRow>(supabase, kv, userId, 'sync_deletions', async (rows) => {
    for (const row of rows) {
      await applyLocalPermanentDeletion(db, userId, { table: row.entity_table, id: row.entity_id });
    }
    return rows.length;
  });
}
