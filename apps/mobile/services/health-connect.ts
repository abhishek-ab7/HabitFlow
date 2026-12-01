import {
  generateUuid,
  getNowIso,
  type FitnessDailyLog,
  type KeyValueStorageAdapter,
  type WorkoutSession,
  type WorkoutType,
} from '@habitflow/core';
import type { LocalDatabaseAdapter } from '@habitflow/storage';

export const HEALTH_CONNECT_LAST_SYNC_KEY = 'habitflow_hc_last_sync_at';
export const HEALTH_CONNECT_SDK_UNAVAILABLE = 1;
export const HEALTH_CONNECT_SDK_UPDATE_REQUIRED = 2;
export const HEALTH_CONNECT_SDK_AVAILABLE = 3;

export type HealthConnectRecordType = 'Steps' | 'SleepSession' | 'Weight' | 'ExerciseSession';
export type HealthConnectAvailability = 'available' | 'update_required' | 'unavailable';
export interface HealthConnectPermission { accessType: 'read' | 'write'; recordType: HealthConnectRecordType; }
export interface HealthConnectRecordMeta { id?: string; clientRecordId?: string; }
export interface HealthConnectReadOptions {
  timeRangeFilter: { operator: 'between'; startTime: string; endTime: string };
}

export const HEALTH_CONNECT_PERMISSIONS: readonly HealthConnectPermission[] = [
  { accessType: 'read', recordType: 'Steps' },
  { accessType: 'read', recordType: 'SleepSession' },
  { accessType: 'read', recordType: 'Weight' },
  { accessType: 'write', recordType: 'Weight' },
  { accessType: 'read', recordType: 'ExerciseSession' },
  { accessType: 'write', recordType: 'ExerciseSession' },
] as const;

export interface HealthConnectRecordMap {
  Steps: { count: number; startTime: string; endTime: string; metadata?: HealthConnectRecordMeta };
  SleepSession: { startTime: string; endTime: string; metadata?: HealthConnectRecordMeta };
  Weight: { time: string; weight?: { inKilograms?: number; value?: number }; metadata?: HealthConnectRecordMeta };
  ExerciseSession: {
    startTime: string;
    endTime: string;
    exerciseType?: number;
    title?: string;
    notes?: string;
    metadata?: HealthConnectRecordMeta;
  };
}

export interface HealthConnectDriver {
  initialize: () => Promise<boolean>;
  getSdkStatus: () => Promise<number>;
  requestPermission: (perms: HealthConnectPermission[]) => Promise<HealthConnectPermission[]>;
  readRecords: <T extends HealthConnectRecordType>(
    recordType: T,
    options: HealthConnectReadOptions
  ) => Promise<{ records: HealthConnectRecordMap[T][] }>;
  getGrantedPermissions?: () => Promise<HealthConnectPermission[]>;
  openHealthConnectSettings?: () => void;
}

export interface SyncHealthConnectDayParams {
  db: LocalDatabaseAdapter;
  kv: KeyValueStorageAdapter;
  userId: string;
  dateStr: string;
  driver?: HealthConnectDriver | null;
  nowIso?: string;
}

export interface SyncHealthConnectDayResult {
  steps: number;
  sleepHours: number | null;
  weightKg: number | null;
  workoutsImported: number;
  syncedAt: string;
}

let cachedDriver: HealthConnectDriver | null = null;

async function resolveDriver(driver?: HealthConnectDriver | null): Promise<HealthConnectDriver | null> {
  if (driver !== undefined) return driver;
  if (cachedDriver) return cachedDriver;
  try {
    const mod = await import('react-native-health-connect');
    cachedDriver = {
      initialize: () => mod.initialize(),
      getSdkStatus: () => mod.getSdkStatus(),
      requestPermission: (perms) =>
        mod.requestPermission(perms) as unknown as Promise<HealthConnectPermission[]>,
      readRecords: (type, opts) =>
        mod.readRecords(type, opts) as unknown as Promise<{ records: HealthConnectRecordMap[typeof type][] }>,
      getGrantedPermissions: () =>
        mod.getGrantedPermissions() as unknown as Promise<HealthConnectPermission[]>,
      openHealthConnectSettings: () => mod.openHealthConnectSettings(),
    };
    return cachedDriver;
  } catch {
    return null;
  }
}

export async function getHealthConnectAvailability(
  driver?: HealthConnectDriver | null
): Promise<HealthConnectAvailability> {
  const hc = await resolveDriver(driver);
  if (!hc) return 'unavailable';
  try {
    const status = await hc.getSdkStatus();
    if (status === HEALTH_CONNECT_SDK_AVAILABLE) return 'available';
    return status === HEALTH_CONNECT_SDK_UPDATE_REQUIRED ? 'update_required' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

export async function requestHealthConnectPermissions(
  driver?: HealthConnectDriver | null
): Promise<{ granted: boolean; permissions: HealthConnectPermission[] }> {
  const hc = await resolveDriver(driver);
  if (!hc || !(await hc.initialize())) return { granted: false, permissions: [] };
  const permissions = await hc.requestPermission([...HEALTH_CONNECT_PERMISSIONS]);
  return { granted: permissions.length > 0, permissions };
}

export async function getGrantedHealthConnectPermissions(
  driver?: HealthConnectDriver | null
): Promise<HealthConnectPermission[]> {
  const hc = await resolveDriver(driver);
  if (!hc?.getGrantedPermissions) return [];
  try {
    await hc.initialize();
    return await hc.getGrantedPermissions();
  } catch {
    return [];
  }
}

export async function getLastHealthConnectSyncAt(kv: KeyValueStorageAdapter): Promise<string | null> {
  return (await kv.getItem(HEALTH_CONNECT_LAST_SYNC_KEY)) ?? null;
}

const roundTwo = (v: number): number => Math.round(v * 100) / 100;

function mapExerciseType(code?: number): WorkoutType {
  if (code === 8 || code === 9 || code === 56 || code === 57 || code === 79) return 'cardio';
  if (code === 48 || code === 71 || code === 83) return 'mobility';
  if (code === 2 || code === 5 || code === 14 || code === 64 || code === 76) return 'sports';
  return 'strength';
}

function extractWeightKg(records: HealthConnectRecordMap['Weight'][]): number | null {
  const sorted = [...records].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    const raw = sorted[i].weight?.inKilograms ?? sorted[i].weight?.value;
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return roundTwo(raw);
  }
  return null;
}

function computeSleepHours(records: HealthConnectRecordMap['SleepSession'][]): number | null {
  let totalMs = 0;
  for (const r of records) {
    const s = Date.parse(r.startTime);
    const e = Date.parse(r.endTime);
    if (Number.isFinite(s) && Number.isFinite(e) && e > s) totalMs += e - s;
  }
  return totalMs > 0 ? roundTwo(totalMs / 3_600_000) : null;
}

async function safeRead<T extends HealthConnectRecordType>(
  hc: HealthConnectDriver,
  type: T,
  opts: HealthConnectReadOptions
): Promise<HealthConnectRecordMap[T][]> {
  try {
    const res = await hc.readRecords(type, opts);
    return Array.isArray(res?.records) ? res.records : [];
  } catch {
    return [];
  }
}

export async function syncHealthConnectDay({
  db, kv, userId, dateStr, driver, nowIso,
}: SyncHealthConnectDayParams): Promise<SyncHealthConnectDayResult> {
  const hc = await resolveDriver(driver);
  if (!hc) throw new Error('Health Connect is unavailable on this device');
  if (!(await hc.initialize())) throw new Error('Failed to initialize Health Connect SDK');

  const cleanDate = dateStr.slice(0, 10);
  const syncedAt = nowIso ?? getNowIso();
  const opts: HealthConnectReadOptions = {
    timeRangeFilter: { operator: 'between', startTime: `${cleanDate}T00:00:00.000Z`, endTime: `${cleanDate}T23:59:59.999Z` },
  };
  const [stepRecs, sleepRecs, weightRecs, exerciseRecs] = await Promise.all([
    safeRead(hc, 'Steps', opts),
    safeRead(hc, 'SleepSession', opts),
    safeRead(hc, 'Weight', opts),
    safeRead(hc, 'ExerciseSession', opts),
  ]);

  const importedSteps = stepRecs.reduce((sum, r) => sum + (Number.isFinite(r.count) ? Math.max(0, Math.round(r.count)) : 0), 0);
  const importedSleep = computeSleepHours(sleepRecs);
  const importedWeight = extractWeightKg(weightRecs);

  const dailyTable = db.getTable<FitnessDailyLog>('fitnessDailyLogs');
  const existing = (await dailyTable.whereCompound(['userId', 'date'], [userId, cleanDate])).find((r) => !r.deletedAt);
  const steps = existing ? Math.max(existing.steps ?? 0, importedSteps) : importedSteps;
  const sleepHours = existing?.sleepHours != null ? existing.sleepHours : importedSleep;
  const weightKg = existing?.weightKg != null ? existing.weightKg : importedWeight;

  if (existing) {
    await dailyTable.update(existing.id, { steps, sleepHours, weightKg, updatedAt: syncedAt });
  } else {
    await dailyTable.add({
      id: generateUuid(), userId, date: cleanDate, waterMl: 0, steps, sleepHours, weightKg,
      lowEnergyMode: false, junkFreeOverride: false, notes: null, deletedAt: null, createdAt: syncedAt, updatedAt: syncedAt,
    });
  }

  const workoutTable = db.getTable<WorkoutSession>('workoutSessions');
  const seen = new Set((await workoutTable.whereCompound(['userId', 'date'], [userId, cleanDate])).map((w) => w.source));
  let workoutsImported = 0;

  for (const r of exerciseRecs) {
    const hcId = r.metadata?.id ?? r.metadata?.clientRecordId ?? `${r.startTime}_${r.endTime}`;
    const sourceKey = `health_connect:${cleanDate}:${hcId}`;
    if (seen.has(sourceKey)) continue;
    const s = Date.parse(r.startTime);
    const e = Date.parse(r.endTime);
    const durationMinutes = Number.isFinite(s) && Number.isFinite(e) && e > s ? Math.max(1, Math.round((e - s) / 60_000)) : 30;
    await workoutTable.add({
      id: generateUuid(), userId, date: cleanDate, title: r.title?.trim() || 'Health Connect Workout',
      workoutType: mapExerciseType(r.exerciseType), durationMinutes, estimatedCaloriesBurned: null,
      exercises: [], rpe: null, notes: r.notes?.trim() || null, source: sourceKey,
      deletedAt: null, createdAt: syncedAt, updatedAt: syncedAt,
    });
    seen.add(sourceKey);
    workoutsImported += 1;
  }

  await kv.setItem(HEALTH_CONNECT_LAST_SYNC_KEY, syncedAt);
  return { steps, sleepHours, weightKg, workoutsImported, syncedAt };
}
