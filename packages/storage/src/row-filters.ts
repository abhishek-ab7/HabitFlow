import type { StorageRecord } from './database-adapter';

export function isActiveRow(row: StorageRecord, userId?: string | null, includeUnowned = false): boolean {
  const owner = row.userId ?? row.user_id;
  return !row.deletedAt && !row.deleted_at && (!userId || owner === userId || (includeUnowned && !owner));
}

export function isDirtyRow(row: StorageRecord, userId: string, includeUnmarked = false): boolean {
  const mark: unknown = row.isDirty;
  return row.userId === userId && (mark === true || mark === 1 || (includeUnmarked && mark == null));
}
