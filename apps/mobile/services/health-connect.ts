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
export type HealthConnectPermissionRecordType = HealthConnectRecordType | 'ReadHealthDataHistory';
export type HealthConnectAvailability = 'available' | 'update_required' | 'unavailable';
export interface HealthConnectPermission {
  accessType: 'read' | 'write';
  recordType: HealthConnectPermissionRecordType;
}
export interface HealthConnectRecordMeta { id?: string; clientRecordId?: string; }
export interface HealthConnectReadOptions {
  timeRangeFilter: { operator: 'between'; startTime: string; endTime: string };
  pageSize?: number;
  pageToken?: string;
  ascendingOrder?: boolean;
}

export const HEALTH_CONNECT_PERMISSIONS: readonly HealthConnectPermission[] = [
  { accessType: 'read', recordType: 'Steps' },
  { accessType: 'read', recordType: 'SleepSession' },
  { accessType: 'read', recordType: 'Weight' },
  { accessType: 'write', recordType: 'Weight' },
  { accessType: 'read', recordType: 'ExerciseSession' },
  { accessType: 'write', recordType: 'ExerciseSession' },
  { accessType: 'read', recordType: 'ReadHealthDataHistory' },
] as const;

export const HEALTH_CONNECT_ALL_HISTORY_DAYS = 1095; // 3 years
const MAX_PAGINATION_PAGES = 50;
const DEFAULT_PAGE_SIZE = 1000;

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
  ) => Promise<{ records: HealthConnectRecordMap[T][]; pageToken?: string }>;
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

export interface SyncHealthConnectHistoryParams {
  db: LocalDatabaseAdapter;
  kv: KeyValueStorageAdapter;
  userId: string;
  /** End date (inclusive) in YYYY-MM-DD format */
  endDateStr: string;
  /** Number of days back from endDateStr (e.g. 30, 90, 1095 for all history) */
  days: number;
  driver?: HealthConnectDriver | null;
  nowIso?: string;
}

export interface SyncHealthConnectHistoryResult {
  daysSynced: number;
  totalSteps: number;
  sleepDaysImported: number;
  weightDaysImported: number;
  workoutsImported: number;
  earliestDate: string | null;
  latestDate: string | null;
  truncatedTo30Days: boolean;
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
        mod.requestPermission(perms as never) as unknown as Promise<HealthConnectPermission[]>,
      readRecords: (type, opts) =>
        mod.readRecords(type, opts) as unknown as Promise<{
          records: HealthConnectRecordMap[typeof type][];
          pageToken?: string;
        }>,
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

export function hasHealthConnectHistoryPermission(
  permissions: readonly HealthConnectPermission[]
): boolean {
  return permissions.some(
    (p) => p.accessType === 'read' && p.recordType === 'ReadHealthDataHistory'
  );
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

async function safeReadAll<T extends HealthConnectRecordType>(
  hc: HealthConnectDriver,
  type: T,
  timeRangeFilter: HealthConnectReadOptions['timeRangeFilter']
): Promise<HealthConnectRecordMap[T][]> {
  const all: HealthConnectRecordMap[T][] = [];
  let pageToken: string | undefined;

  for (let page = 0; page < MAX_PAGINATION_PAGES; page += 1) {
    try {
      const res = await hc.readRecords(type, {
        timeRangeFilter,
        pageSize: DEFAULT_PAGE_SIZE,
        ...(pageToken ? { pageToken } : {}),
      });
      if (Array.isArray(res?.records) && res.records.length > 0) {
        all.push(...res.records);
      }
      if (!res?.pageToken || res.pageToken === pageToken) break;
      pageToken = res.pageToken;
    } catch {
      break;
    }
  }

  return all;
}

function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function extractIsoDate(iso?: string): string | null {
  if (!iso || typeof iso !== 'string') return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString().slice(0, 10);
}

export async function syncHealthConnectDay({
  db, kv, userId, dateStr, driver, nowIso,
}: SyncHealthConnectDayParams): Promise<SyncHealthConnectDayResult> {
  const hc = await resolveDriver(driver);
  if (!hc) throw new Error('Health Connect is unavailable on this device');
  if (!(await hc.initialize())) throw new Error('Failed to initialize Health Connect SDK');

  const cleanDate = dateStr.slice(0, 10);
  const syncedAt = nowIso ?? getNowIso();
  const timeRangeFilter: HealthConnectReadOptions['timeRangeFilter'] = {
    operator: 'between',
    startTime: `${cleanDate}T00:00:00.000Z`,
    endTime: `${cleanDate}T23:59:59.999Z`,
  };
  const [stepRecs, sleepRecs, weightRecs, exerciseRecs] = await Promise.all([
    safeReadAll(hc, 'Steps', timeRangeFilter),
    safeReadAll(hc, 'SleepSession', timeRangeFilter),
    safeReadAll(hc, 'Weight', timeRangeFilter),
    safeReadAll(hc, 'ExerciseSession', timeRangeFilter),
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

export async function syncHealthConnectHistory({
  db,
  kv,
  userId,
  endDateStr,
  days,
  driver,
  nowIso,
}: SyncHealthConnectHistoryParams): Promise<SyncHealthConnectHistoryResult> {
  const hc = await resolveDriver(driver);
  if (!hc) throw new Error('Health Connect is unavailable on this device');
  if (!(await hc.initialize())) throw new Error('Failed to initialize Health Connect SDK');

  const cleanEndDate = endDateStr.slice(0, 10);
  const requestedDays = Math.max(1, Math.round(days));
  let effectiveDays = requestedDays;
  let truncatedTo30Days = false;

  if (requestedDays > 30 && hc.getGrantedPermissions) {
    try {
      const granted = await hc.getGrantedPermissions();
      if (!hasHealthConnectHistoryPermission(granted)) {
        effectiveDays = 30;
        truncatedTo30Days = true;
      }
    } catch {
      // Proceed and let Health Connect enforce permissions
    }
  }

  const startDate = shiftIsoDate(cleanEndDate, -(effectiveDays - 1));
  const syncedAt = nowIso ?? getNowIso();
  const timeRangeFilter: HealthConnectReadOptions['timeRangeFilter'] = {
    operator: 'between',
    startTime: `${startDate}T00:00:00.000Z`,
    endTime: `${cleanEndDate}T23:59:59.999Z`,
  };

  const [stepRecs, sleepRecs, weightRecs, exerciseRecs] = await Promise.all([
    safeReadAll(hc, 'Steps', timeRangeFilter),
    safeReadAll(hc, 'SleepSession', timeRangeFilter),
    safeReadAll(hc, 'Weight', timeRangeFilter),
    safeReadAll(hc, 'ExerciseSession', timeRangeFilter),
  ]);

  // Bucket records by date (YYYY-MM-DD)
  const stepsByDay = new Map<string, number>();
  for (const r of stepRecs) {
    const day = extractIsoDate(r.startTime) ?? extractIsoDate(r.endTime);
    if (!day) continue;
    const count = Number.isFinite(r.count) ? Math.max(0, Math.round(r.count)) : 0;
    if (count > 0) stepsByDay.set(day, (stepsByDay.get(day) ?? 0) + count);
  }

  const sleepByDay = new Map<string, HealthConnectRecordMap['SleepSession'][]>();
  for (const r of sleepRecs) {
    // Attribute sleep session to wake-up date (endTime), falling back to startTime
    const day = extractIsoDate(r.endTime) ?? extractIsoDate(r.startTime);
    if (!day) continue;
    const list = sleepByDay.get(day) ?? [];
    list.push(r);
    sleepByDay.set(day, list);
  }

  const weightByDay = new Map<string, HealthConnectRecordMap['Weight'][]>();
  for (const r of weightRecs) {
    const day = extractIsoDate(r.time);
    if (!day) continue;
    const list = weightByDay.get(day) ?? [];
    list.push(r);
    weightByDay.set(day, list);
  }

  const touchedDays = new Set<string>([
    ...stepsByDay.keys(),
    ...sleepByDay.keys(),
    ...weightByDay.keys(),
  ]);

  const dailyTable = db.getTable<FitnessDailyLog>('fitnessDailyLogs');
  const existingLogs = (await dailyTable.whereEquals('userId', userId)).filter((r) => !r.deletedAt);
  const existingByDate = new Map<string, FitnessDailyLog>();
  for (const log of existingLogs) {
    existingByDate.set(log.date.slice(0, 10), log);
  }

  let totalSteps = 0;
  let sleepDaysImported = 0;
  let weightDaysImported = 0;
  const sortedTouchedDays = Array.from(touchedDays).sort();

  for (const day of sortedTouchedDays) {
    const importedSteps = stepsByDay.get(day) ?? 0;
    const importedSleep = computeSleepHours(sleepByDay.get(day) ?? []);
    const importedWeight = extractWeightKg(weightByDay.get(day) ?? []);

    if (importedSteps <= 0 && importedSleep == null && importedWeight == null) continue;

    const existing = existingByDate.get(day);
    const steps = existing ? Math.max(existing.steps ?? 0, importedSteps) : importedSteps;
    const sleepHours = existing?.sleepHours != null ? existing.sleepHours : importedSleep;
    const weightKg = existing?.weightKg != null ? existing.weightKg : importedWeight;

    totalSteps += importedSteps;
    if (importedSleep != null) sleepDaysImported += 1;
    if (importedWeight != null) weightDaysImported += 1;

    if (existing) {
      const changed =
        steps !== (existing.steps ?? 0) ||
        sleepHours !== (existing.sleepHours ?? null) ||
        weightKg !== (existing.weightKg ?? null);
      if (changed) {
        await dailyTable.update(existing.id, { steps, sleepHours, weightKg, updatedAt: syncedAt });
      }
    } else {
      await dailyTable.add({
        id: generateUuid(),
        userId,
        date: day,
        waterMl: 0,
        steps,
        sleepHours,
        weightKg,
        lowEnergyMode: false,
        junkFreeOverride: false,
        notes: null,
        deletedAt: null,
        createdAt: syncedAt,
        updatedAt: syncedAt,
      });
    }
  }

  const workoutTable = db.getTable<WorkoutSession>('workoutSessions');
  const existingWorkouts = await workoutTable.whereEquals('userId', userId);
  const seen = new Set(existingWorkouts.map((w) => w.source));
  let workoutsImported = 0;
  const workoutDays = new Set<string>();

  for (const r of exerciseRecs) {
    const day = extractIsoDate(r.startTime) ?? extractIsoDate(r.endTime);
    if (!day) continue;
    const hcId = r.metadata?.id ?? r.metadata?.clientRecordId ?? `${r.startTime}_${r.endTime}`;
    const sourceKey = `health_connect:${day}:${hcId}`;
    if (seen.has(sourceKey)) continue;
    const s = Date.parse(r.startTime);
    const e = Date.parse(r.endTime);
    const durationMinutes =
      Number.isFinite(s) && Number.isFinite(e) && e > s
        ? Math.max(1, Math.round((e - s) / 60_000))
        : 30;
    await workoutTable.add({
      id: generateUuid(),
      userId,
      date: day,
      title: r.title?.trim() || 'Health Connect Workout',
      workoutType: mapExerciseType(r.exerciseType),
      durationMinutes,
      estimatedCaloriesBurned: null,
      exercises: [],
      rpe: null,
      notes: r.notes?.trim() || null,
      source: sourceKey,
      deletedAt: null,
      createdAt: syncedAt,
      updatedAt: syncedAt,
    });
    seen.add(sourceKey);
    workoutDays.add(day);
    workoutsImported += 1;
  }

  const allDays = Array.from(new Set([...sortedTouchedDays, ...workoutDays])).sort();
  await kv.setItem(HEALTH_CONNECT_LAST_SYNC_KEY, syncedAt);

  return {
    daysSynced: allDays.length,
    totalSteps,
    sleepDaysImported,
    weightDaysImported,
    workoutsImported,
    earliestDate: allDays[0] ?? null,
    latestDate: allDays[allDays.length - 1] ?? null,
    truncatedTo30Days,
    syncedAt,
  };
}
