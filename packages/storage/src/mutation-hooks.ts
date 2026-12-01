/**
 * Pure sync-metadata mutation helpers matching Dexie hooks in
 * `apps/web/src/lib/db.ts` (lines 439-460) with 100% parity.
 */

export interface SyncMetadata {
  isDirty?: boolean;
  generationCounter?: number;
}

/**
 * Replicates the Dexie `creating` hook:
 * - If `record.isDirty === false` (e.g. remote sync pull), preserve as-is.
 * - Otherwise set `isDirty = true` and `generationCounter = record.generationCounter ?? 1`.
 */
export function applyCreateSyncMeta<T extends object>(record: T & SyncMetadata): T & SyncMetadata {
  if (record.isDirty === false) {
    return { ...record };
  }

  return {
    ...record,
    isDirty: true,
    generationCounter: record.generationCounter ?? 1,
  };
}

/**
 * Replicates the Dexie `updating` hook:
 * - If `patch.isDirty === false` (sync-ack bypass), return patch unchanged
 *   without incrementing `generationCounter`.
 * - Otherwise set `isDirty = true` and increment
 *   `generationCounter = (existing.generationCounter ?? 1) + 1`.
 */
export function applyUpdateSyncMeta<T extends object>(
  existing: T & SyncMetadata,
  patch: Partial<T> & SyncMetadata
): Partial<T> & SyncMetadata {
  if (patch.isDirty === false) {
    return { ...patch };
  }

  return {
    ...patch,
    isDirty: true,
    generationCounter: (existing.generationCounter ?? 1) + 1,
  };
}
