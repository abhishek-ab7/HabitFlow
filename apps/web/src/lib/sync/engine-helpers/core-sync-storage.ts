import { db, pendingCoreDeletionKey } from '@/lib/db';
import { createDexieDatabaseAdapter } from '@habitflow/storage';
import type { DeletionJournal } from '@habitflow/sync-engine';

export const browserSyncStorage = {
  getItem(key: string): string | null {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  },
  setItem(key: string, value: string): void {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  },
  removeItem(key: string): void {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  },
};

export function webCoreSyncDatabase() {
  return createDexieDatabaseAdapter(db);
}

export const webDeletionJournal: DeletionJournal = {
  list(userId) {
    return db.pendingCoreDeletions.where('userId').equals(userId).toArray();
  },
  async add(userId, deletions) {
    await db.pendingCoreDeletions.bulkPut(deletions.map((deletion) => ({
      ...deletion,
      userId,
      key: pendingCoreDeletionKey(userId, deletion),
    })));
  },
  remove(userId, deletion) {
    return db.pendingCoreDeletions.delete(pendingCoreDeletionKey(userId, deletion));
  },
};
