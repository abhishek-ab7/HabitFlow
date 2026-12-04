/* eslint-disable @typescript-eslint/no-explicit-any */
import { vi } from 'vitest';
import type { KeyValueStorageAdapter, NetworkLifecycleAdapter } from '@habitflow/core';
import type { SupabaseClientLike } from '../index';

export interface MockSupabaseOptions {
  userId?: string | null;
  missingColumns?: Record<string, string[]>;
}

export function createMockSupabase(options: MockSupabaseOptions = {}) {
  const tables = new Map<string, Record<string, any>[]>();
  const missingCols = options.missingColumns ?? {};
  const realtimeHandlers: Array<{ table: string; cb: () => void }> = [];
  const removedChannels: unknown[] = [];
  let revision = 0;

  const getRows = (table: string) => {
    let rows = tables.get(table);
    if (!rows) {
      rows = [];
      tables.set(table, rows);
    }
    return rows;
  };

  const upsertIntoTable = (
    table: string,
    payload: Record<string, any> | Record<string, any>[],
    opts?: { onConflict?: string }
  ) => {
    const incoming = Array.isArray(payload) ? payload : [payload];
    const disallowed = missingCols[table] ?? [];
    for (const col of disallowed) {
      if (incoming.some((row) => Object.prototype.hasOwnProperty.call(row, col))) {
        return {
          error: {
            code: 'PGRST204',
            message: `Could not find the '${col}' column of '${table}' in the schema cache`,
          },
        };
      }
    }

    const rows = getRows(table);
    const conflictCols = (opts?.onConflict ?? 'id').split(',').map((c) => c.trim());

    for (const row of incoming) {
      const idx = rows.findIndex((existing) =>
        conflictCols.every((col) => existing[col] !== undefined && existing[col] === row[col])
      );
      if (idx >= 0) {
        rows[idx] = { ...rows[idx], ...row, sync_revision: ++revision };
      } else {
        rows.push({ ...row, sync_revision: ++revision });
      }
    }
    return { error: null };
  };

  const client: SupabaseClientLike = {
    auth: {
      getSession: async () => ({
        data: { session: options.userId ? { user: { id: options.userId } } : null },
      }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
    from: ((table: string) => ({
      select: () => {
        const filters: Array<(r: any) => boolean> = [];
        let orderedBy: string | undefined;
        let ascending = true;
        let limit = Infinity;
        const query: any = {
          eq: (col: string, val: any) => {
            filters.push((r) => r[col] === val);
            return query;
          },
          gt: (col: string, val: any) => {
            filters.push((r) => typeof val === 'number' ? r[col] > val : String(r[col] ?? '') > String(val));
            return query;
          },
          order: (col: string, options: { ascending: boolean }) => {
            orderedBy = col;
            ascending = options.ascending;
            return query;
          },
          limit: (count: number) => {
            limit = count;
            return query;
          },
          maybeSingle: async () => {
            const matched = getRows(table).filter((r) => filters.every((fn) => fn(r)));
            return { data: matched[0] ?? null, error: null };
          },
          then: (resolve: (v: any) => void) => {
            const rows = getRows(table);
            for (const row of rows) row.sync_revision ??= ++revision;
            const matched = rows.filter((r) => filters.every((fn) => fn(r)));
            const column = orderedBy;
            if (column) matched.sort((a, b) => (ascending ? 1 : -1) * (a[column] - b[column]));
            resolve({ data: matched.slice(0, limit).map((r) => ({ ...r })), error: null });
          },
        };
        return query;
      },
      upsert: async (payload: any, opts?: { onConflict?: string }) =>
        upsertIntoTable(table, payload, opts),
      delete: () => {
        const filters: Array<(r: any) => boolean> = [];
        const delQuery: any = {
          eq: (col: string, val: any) => {
            filters.push((r) => r[col] === val);
            return delQuery;
          },
          then: (resolve: (v: any) => void) => {
            const remaining = getRows(table).filter((r) => !filters.every((fn) => fn(r)));
            tables.set(table, remaining);
            resolve({ error: null });
          },
        };
        return delQuery;
      },
    })) as any,
    channel: (() => {
      const ch: any = {
        on: (_event: string, filter: { table: string }, cb: () => void) => {
          realtimeHandlers.push({ table: filter.table, cb });
          return ch;
        },
        subscribe: (statusCb?: (status: string) => void) => {
          statusCb?.('SUBSCRIBED');
          return ch;
        },
      };
      return ch;
    }) as any,
    removeChannel: ((ch: unknown) => {
      removedChannels.push(ch);
      return Promise.resolve('ok');
    }) as any,
  };

  return { client, tables, getRows, realtimeHandlers, removedChannels };
}

export function createMemoryKv(): KeyValueStorageAdapter & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

export function createMockNetwork(initialOnline = true): NetworkLifecycleAdapter & {
  setOnline(next: boolean): void;
  triggerForeground(): void;
} {
  let online = initialOnline;
  const onlineCbs = new Set<() => void>();
  const offlineCbs = new Set<() => void>();
  const fgCbs = new Set<() => void>();
  return {
    isOnline: () => online,
    onOnline: (cb) => {
      onlineCbs.add(cb);
      return () => onlineCbs.delete(cb);
    },
    onOffline: (cb) => {
      offlineCbs.add(cb);
      return () => offlineCbs.delete(cb);
    },
    onForeground: (cb) => {
      fgCbs.add(cb);
      return () => fgCbs.delete(cb);
    },
    setOnline: (next) => {
      online = next;
      (next ? onlineCbs : offlineCbs).forEach((cb) => cb());
    },
    triggerForeground: () => fgCbs.forEach((cb) => cb()),
  };
}
