import { generateUuid, getNowIso } from '@habitflow/core';
import type { SyncTableName } from '@habitflow/storage';
import { getControllersRuntime, resolveRuntimeUserId } from '../runtime';

export interface SoftDeletableEntity {
  id: string;
  userId?: string;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function createFinanceRecord<T extends SoftDeletableEntity>(
  tableName: SyncTableName,
  payload: Omit<T, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'deletedAt'> & { id?: string }
): Promise<T> {
  const { db } = getControllersRuntime();
  const userId = resolveRuntimeUserId();
  const now = getNowIso();
  const record = {
    ...payload,
    id: payload.id ?? generateUuid(),
    userId,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  } as T;
  await db.getTable<T>(tableName).add(record);
  return record;
}

export async function updateFinanceRecord<T extends SoftDeletableEntity>(
  tableName: SyncTableName,
  list: T[],
  id: string,
  patch: Partial<T>
): Promise<{ updated: T | undefined; nextList: T[] }> {
  const existing = list.find((item) => item.id === id);
  if (!existing) return { updated: undefined, nextList: list };
  const { db } = getControllersRuntime();
  const now = getNowIso();
  const changes: Partial<T> = { ...patch, updatedAt: now };
  await db.getTable<T>(tableName).update(id, changes);
  const updated: T = { ...existing, ...changes };
  return {
    updated,
    nextList: list.map((item) => (item.id === id ? updated : item)),
  };
}

export async function softDeleteFinanceRecord<T extends SoftDeletableEntity>(
  tableName: SyncTableName,
  list: T[],
  id: string
): Promise<T[]> {
  const { db } = getControllersRuntime();
  const now = getNowIso();
  await db.getTable<T>(tableName).update(id, { deletedAt: now, updatedAt: now } as Partial<T>);
  return list.filter((item) => item.id !== id);
}
