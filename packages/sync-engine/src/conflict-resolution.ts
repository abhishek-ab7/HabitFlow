/**
 * Platform-neutral conflict resolution utilities for bidirectional sync.
 * Priority order:
 * 1. Custom comparison (if provided)
 * 2. Completed always wins (if preferCompleted=true)
 * 3. Completed status wins (if completedStatuses provided)
 * 4. Highest value wins (for numeric fields like XP/gems/level)
 * 5. Most recent timestamp wins (using updated_at / updatedAt / created_at / createdAt)
 * 6. Local wins on timestamp tie
 */

export interface ConflictResolutionResult<T> {
  winner: 'local' | 'remote' | 'equal';
  data: T;
  reason: string;
}

export interface ConflictResolutionOptions<T = Record<string, unknown>> {
  preferCompleted?: boolean;
  completedStatuses?: string[];
  preferHigherValues?: Array<keyof T | string>;
  customComparison?: (local: T, remote: T) => 'local' | 'remote' | 'equal' | null;
}

export type ComparableRecord = {
  updated_at?: string | null;
  updatedAt?: string | null;
  created_at?: string | null;
  createdAt?: string | null;
  completed?: boolean;
  status?: string;
};

function resolveByCompletion<T extends ComparableRecord>(
  local: T,
  remote: T,
  preferCompleted?: boolean
): ConflictResolutionResult<T> | null {
  if (!preferCompleted) return null;
  if (!('completed' in local) || !('completed' in remote)) return null;
  const localDone = local.completed === true;
  const remoteDone = remote.completed === true;
  if (localDone === remoteDone) return null;
  return localDone
    ? { winner: 'local', data: local, reason: 'Local is completed (completed always wins)' }
    : { winner: 'remote', data: remote, reason: 'Remote is completed (completed always wins)' };
}

function resolveByStatus<T extends ComparableRecord>(
  local: T,
  remote: T,
  completedStatuses?: string[]
): ConflictResolutionResult<T> | null {
  if (!completedStatuses || completedStatuses.length === 0) return null;
  if (!('status' in local) || !('status' in remote)) return null;
  const localStatus = String(local.status ?? '');
  const remoteStatus = String(remote.status ?? '');
  const localDone = completedStatuses.includes(localStatus);
  const remoteDone = completedStatuses.includes(remoteStatus);
  if (localDone === remoteDone) return null;
  return localDone
    ? {
        winner: 'local',
        data: local,
        reason: `Local has completed status: ${localStatus} (completed status wins)`,
      }
    : {
        winner: 'remote',
        data: remote,
        reason: `Remote has completed status: ${remoteStatus} (completed status wins)`,
      };
}

function compareNumericField<T>(
  local: T,
  remote: T,
  field: keyof T | string
): ConflictResolutionResult<T> | null {
  const localValue = (local as Record<string, unknown>)[String(field)];
  const remoteValue = (remote as Record<string, unknown>)[String(field)];
  if (typeof localValue !== 'number' || typeof remoteValue !== 'number') return null;
  if (localValue === remoteValue) return null;
  const winner = localValue > remoteValue ? 'local' : 'remote';
  const high = Math.max(localValue, remoteValue);
  const low = Math.min(localValue, remoteValue);
  const label = winner === 'local' ? 'Local' : 'Remote';
  return {
    winner,
    data: winner === 'local' ? local : remote,
    reason: `${label} has higher ${String(field)}: ${high} > ${low} (highest value wins)`,
  };
}

function resolveByHigherValue<T>(
  local: T,
  remote: T,
  fields?: Array<keyof T | string>
): ConflictResolutionResult<T> | null {
  if (!fields?.length) return null;
  for (const field of fields) {
    const res = compareNumericField(local, remote, field);
    if (res) return res;
  }
  return null;
}

function extractRecordTime(record: ComparableRecord): number {
  const raw = record.updated_at ?? record.updatedAt ?? record.created_at ?? record.createdAt ?? 0;
  const ts = new Date(raw).getTime();
  return Number.isFinite(ts) ? ts : 0;
}

function resolveByTimestamp<T extends ComparableRecord>(
  local: T,
  remote: T
): ConflictResolutionResult<T> {
  const localTime = extractRecordTime(local);
  const remoteTime = extractRecordTime(remote);
  if (localTime > remoteTime) {
    return {
      winner: 'local',
      data: local,
      reason: `Local is newer: ${new Date(localTime).toISOString()} (timestamp wins)`,
    };
  }
  if (remoteTime > localTime) {
    return {
      winner: 'remote',
      data: remote,
      reason: `Remote is newer: ${new Date(remoteTime).toISOString()} (timestamp wins)`,
    };
  }
  return {
    winner: 'equal',
    data: local,
    reason: 'Timestamps equal, keeping local (tie-breaker)',
  };
}

function resolveByCustom<T>(
  local: T,
  remote: T,
  customComparison?: (local: T, remote: T) => 'local' | 'remote' | 'equal' | null
): ConflictResolutionResult<T> | null {
  if (!customComparison) return null;
  const custom = customComparison(local, remote);
  if (!custom || custom === 'equal') return null;
  return {
    winner: custom,
    data: custom === 'local' ? local : remote,
    reason: 'Custom comparison logic',
  };
}

export function resolveConflict<T extends ComparableRecord>(
  local: T,
  remote: T,
  options: ConflictResolutionOptions<T> = {}
): ConflictResolutionResult<T> {
  const resolvers: Array<() => ConflictResolutionResult<T> | null> = [
    () => resolveByCustom(local, remote, options.customComparison),
    () => resolveByCompletion(local, remote, options.preferCompleted),
    () => resolveByStatus(local, remote, options.completedStatuses),
    () => resolveByHigherValue(local, remote, options.preferHigherValues),
  ];

  for (const check of resolvers) {
    const res = check();
    if (res) return res;
  }
  return resolveByTimestamp(local, remote);
}

function mergeStatsMap(
  localStats?: Record<string, number>,
  remoteStats?: Record<string, number>
): Record<string, number> | undefined {
  if (!localStats && !remoteStats) return undefined;
  const mergedStats: Record<string, number> = { ...localStats, ...remoteStats };
  if (!localStats || !remoteStats) return mergedStats;
  for (const key of Object.keys(mergedStats)) {
    mergedStats[key] = Math.max(localStats[key] || 0, remoteStats[key] || 0);
  }
  return mergedStats;
}

const maxNum = (a?: number, b?: number) => Math.max(a || 0, b || 0);

export function mergeGamificationFields<
  T extends {
    xp?: number;
    level?: number;
    gems?: number;
    streakShield?: number;
    stats?: Record<string, number>;
    unlockedThemes?: string[];
  },
>(local: T, remote: T): T {
  const mergedThemes = Array.from(
    new Set([...(local.unlockedThemes || []), ...(remote.unlockedThemes || [])])
  );
  return {
    ...local,
    xp: maxNum(local.xp, remote.xp),
    level: maxNum(local.level, remote.level),
    gems: maxNum(local.gems, remote.gems),
    streakShield: maxNum(local.streakShield, remote.streakShield),
    stats: mergeStatsMap(local.stats, remote.stats),
    unlockedThemes: mergedThemes,
  };
}
