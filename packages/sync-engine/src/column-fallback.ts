import type { SupabaseClientLike, SyncLogger } from './types';

const missingColumnsByTable = new Map<string, Set<string>>();
const missingTables = new Set<string>();

const MISSING_RELATION_CODES = new Set(['PGRST205', '42P01']);
const MISSING_RELATION_PHRASES = [
  'Could not find the table',
  'in the schema cache',
  'does not exist',
];

const MISSING_COLUMN_PATTERNS = [
  /Could not find the ['"]([a-z0-9_]+)['"] column/i,
  /column\s+["']?([a-z0-9_]+)["']?\s+(?:of|does not exist)/i,
  /column\s+["']?([a-z0-9_]+)["']?\s+does not exist/i,
];

export interface PostgrestErrorLike {
  code?: unknown;
  status?: unknown;
  statusCode?: unknown;
  message?: unknown;
  details?: unknown;
  hint?: unknown;
}

function joinErrorFields(err: PostgrestErrorLike): string {
  return [err.message, err.details, err.hint].filter(Boolean).join(' ');
}

export function isMissingRelationError(err: PostgrestErrorLike | null | undefined): boolean {
  if (!err) return false;
  if (MISSING_RELATION_CODES.has(String(err.code || ''))) return true;
  if (Number(err.status) === 404 || Number(err.statusCode) === 404) return true;
  const msg = joinErrorFields(err);
  return MISSING_RELATION_PHRASES.some((phrase) => msg.includes(phrase));
}

export function extractMissingColumnName(err: PostgrestErrorLike | null | undefined): string | null {
  if (!err) return null;
  const msg = joinErrorFields(err);
  for (const pattern of MISSING_COLUMN_PATTERNS) {
    const match = msg.match(pattern);
    if (match) return match[1];
  }
  return null;
}

export function isMissingColumnKnown(table: string, column: string): boolean {
  return missingColumnsByTable.get(table)?.has(column) ?? false;
}

export function stripKnownMissingColumnsFromRow<T extends Record<string, unknown>>(
  table: string,
  row: T
): T {
  const cols = missingColumnsByTable.get(table);
  if (!cols || cols.size === 0) return row;
  const copy = { ...row };
  for (const col of cols) {
    delete copy[col];
  }
  return copy;
}

export function recordMissingColumnForTable(
  table: string,
  col: string,
  logger?: SyncLogger
): void {
  let set = missingColumnsByTable.get(table);
  if (!set) {
    set = new Set();
    missingColumnsByTable.set(table, set);
  }
  set.add(col);
  logger?.info(
    `[SyncFallback] Detected missing remote column '${col}' on table '${table}'. Stripping for subsequent upserts.`
  );
}

export function clearMissingColumnCache(table?: string): void {
  if (table) {
    missingColumnsByTable.delete(table);
  } else {
    missingColumnsByTable.clear();
  }
}

export function isRemoteTableMissing(table: string): boolean {
  return missingTables.has(table);
}

export function markRemoteTableMissing(table: string, logger?: SyncLogger): void {
  missingTables.add(table);
  logger?.warn(
    `[SyncFallback] Remote table '${table}' does not exist; skipping for this session.`
  );
}

export function clearMissingTableCache(table?: string): void {
  if (table) {
    missingTables.delete(table);
  } else {
    missingTables.clear();
  }
}

function isTimestampNewer(
  local: { updatedAt?: string; updated_at?: string },
  remote: { updated_at?: string; updatedAt?: string }
): boolean {
  const remoteUpdated = remote.updated_at || remote.updatedAt;
  const localUpdated = local.updatedAt || local.updated_at;
  if (!remoteUpdated || !localUpdated) return false;
  return new Date(remoteUpdated).getTime() > new Date(localUpdated).getTime();
}

export function shouldApplyRemoteRecord(
  local: { generationCounter?: number; updatedAt?: string; updated_at?: string } | undefined,
  remote: { generation_counter?: number; updated_at?: string; updatedAt?: string }
): boolean {
  if (!local) return true;
  const remoteGen = Number(remote.generation_counter || 0);
  const localGen = Number(local.generationCounter || 0);
  if (remoteGen > localGen) return true;
  if (remoteGen !== localGen) return false;
  return isTimestampNewer(local, remote);
}

function isMissingColumnError(error: PostgrestErrorLike | null | undefined): boolean {
  if (!error) return false;
  const code = String(error.code || '');
  if (code === 'PGRST204' || code === '42703') return true;
  const msg = String(error.message || '');
  return msg.includes('Could not find') || msg.includes('does not exist');
}

function stripPayload(
  table: string,
  input: Record<string, unknown> | Array<Record<string, unknown>>
): Record<string, unknown> | Array<Record<string, unknown>> {
  return Array.isArray(input)
    ? input.map((row) => stripKnownMissingColumnsFromRow(table, row))
    : stripKnownMissingColumnsFromRow(table, input);
}

function hasPayloadProperty(
  input: Record<string, unknown> | Array<Record<string, unknown>>,
  col: string
): boolean {
  return Array.isArray(input)
    ? input.some((row) => Object.prototype.hasOwnProperty.call(row, col))
    : Object.prototype.hasOwnProperty.call(input, col);
}

async function executeUpsert(
  supabase: SupabaseClientLike,
  table: string,
  payload: Record<string, unknown> | Array<Record<string, unknown>>,
  options?: { onConflict?: string }
): Promise<{ error: PostgrestErrorLike | null }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tableRef = supabase.from(table) as any;
  return options?.onConflict ? tableRef.upsert(payload, options) : tableRef.upsert(payload);
}

/**
 * Upserts a single row or batch of rows to Supabase, automatically stripping
 * any individual columns missing in PostgREST / PostgreSQL schema cache (PGRST204 / 42703).
 */
export async function upsertRowsWithColumnFallback(
  supabase: SupabaseClientLike,
  table: string,
  payload: Record<string, unknown> | Array<Record<string, unknown>>,
  options?: { onConflict?: string; logger?: SyncLogger }
): Promise<{ error: PostgrestErrorLike | null }> {
  let currentPayload = stripPayload(table, payload);
  if (Array.isArray(currentPayload) && currentPayload.length === 0) {
    return { error: null };
  }

  const upsertOpts = options?.onConflict ? { onConflict: options.onConflict } : undefined;
  let { error } = await executeUpsert(supabase, table, currentPayload, upsertOpts);
  let attempts = 0;

  while (attempts < 12 && isMissingColumnError(error)) {
    const missingCol = extractMissingColumnName(error);
    if (!missingCol || !hasPayloadProperty(currentPayload, missingCol)) break;

    recordMissingColumnForTable(table, missingCol, options?.logger);
    currentPayload = stripPayload(table, currentPayload);
    attempts++;
    ({ error } = await executeUpsert(supabase, table, currentPayload, upsertOpts));
  }

  return { error };
}
