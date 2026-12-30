import {
  generateUuid,
  getIstIsoDate,
  getNowIso,
  type FitnessDailyLog,
  type KeyValueStorageAdapter,
  type MealLog,
  type MealType,
  type WorkoutSession,
  type WorkoutType,
} from '@habitflow/core';
import type { LocalDatabaseAdapter } from '@habitflow/storage';

export const HEALTH_CONNECT_LAST_SYNC_KEY = 'habitflow_hc_last_sync_at';
export const HEALTH_CONNECT_SDK_UNAVAILABLE = 1;
export const HEALTH_CONNECT_SDK_UPDATE_REQUIRED = 2;
export const HEALTH_CONNECT_SDK_AVAILABLE = 3;

export type HealthConnectRecordType = 'Steps' | 'SleepSession' | 'Weight' | 'ExerciseSession';
export type HealthConnectWriteRecordType =
  | 'Nutrition'
  | 'Hydration'
  | 'ExerciseSession'
  | 'ActiveCaloriesBurned'
  | 'Weight';
export type HealthConnectPermissionRecordType =
  | HealthConnectRecordType
  | HealthConnectWriteRecordType
  | 'ReadHealthDataHistory';
export type HealthConnectAvailability = 'available' | 'update_required' | 'unavailable';
export interface HealthConnectPermission {
  accessType: 'read' | 'write';
  recordType: HealthConnectPermissionRecordType;
}
export interface HealthConnectRecordMeta {
  id?: string;
  clientRecordId?: string;
  clientRecordVersion?: number;
  recordingMethod?: number;
}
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
  { accessType: 'write', recordType: 'ActiveCaloriesBurned' },
  { accessType: 'write', recordType: 'Nutrition' },
  { accessType: 'write', recordType: 'Hydration' },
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

export type HealthConnectWriteRecord =
  | {
      recordType: 'Nutrition';
      startTime: string;
      endTime: string;
      name?: string;
      mealType: number;
      energy?: { value: number; unit: 'kilocalories' };
      protein?: { value: number; unit: 'grams' };
      totalCarbohydrate?: { value: number; unit: 'grams' };
      totalFat?: { value: number; unit: 'grams' };
      dietaryFiber?: { value: number; unit: 'grams' };
      metadata?: HealthConnectRecordMeta;
    }
  | {
      recordType: 'Hydration';
      startTime: string;
      endTime: string;
      volume: { value: number; unit: 'milliliters' };
      metadata?: HealthConnectRecordMeta;
    }
  | {
      recordType: 'ExerciseSession';
      startTime: string;
      endTime: string;
      exerciseType: number;
      title?: string;
      notes?: string;
      metadata?: HealthConnectRecordMeta;
    }
  | {
      recordType: 'ActiveCaloriesBurned';
      startTime: string;
      endTime: string;
      energy: { value: number; unit: 'kilocalories' };
      metadata?: HealthConnectRecordMeta;
    }
  | {
      recordType: 'Weight';
      time: string;
      weight: { value: number; unit: 'kilograms' };
      metadata?: HealthConnectRecordMeta;
    };

export interface PushHealthConnectParams {
  db: LocalDatabaseAdapter;
  userId: string;
  startDate: string;
  endDate: string;
  driver?: HealthConnectDriver | null;
}

export interface PushHealthConnectResult {
  mealsExported: number;
  workoutsExported: number;
  hydrationDaysExported: number;
  weightDaysExported: number;
  recordsDeleted: number;
}

export interface HealthConnectDriver {
  initialize: () => Promise<boolean>;
  getSdkStatus: () => Promise<number>;
  requestPermission: (perms: HealthConnectPermission[]) => Promise<HealthConnectPermission[]>;
  readRecords: <T extends HealthConnectRecordType>(
    recordType: T,
    options: HealthConnectReadOptions
  ) => Promise<{ records: HealthConnectRecordMap[T][]; pageToken?: string }>;
  insertRecords?: (records: HealthConnectWriteRecord[]) => Promise<string[]>;
  deleteRecordsByUuids?: (
    recordType: HealthConnectWriteRecordType,
    recordIdsList: string[],
    clientRecordIdsList: string[]
  ) => Promise<void>;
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
  exported?: PushHealthConnectResult;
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
  exported?: PushHealthConnectResult;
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
      insertRecords: (records) => mod.insertRecords(records as never),
      deleteRecordsByUuids: (recordType, recordIdsList, clientRecordIdsList) =>
        mod.deleteRecordsByUuids(recordType as never, recordIdsList, clientRecordIdsList),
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

  let exported: PushHealthConnectResult | undefined;
  if (hc.insertRecords) {
    exported = await pushHabitFlowToHealthConnect({
      db,
      userId,
      startDate: cleanDate,
      endDate: cleanDate,
      driver: hc,
    });
  }

  await kv.setItem(HEALTH_CONNECT_LAST_SYNC_KEY, syncedAt);
  return {
    steps,
    sleepHours,
    weightKg,
    workoutsImported,
    ...(exported ? { exported } : {}),
    syncedAt,
  };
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

  let exported: PushHealthConnectResult | undefined;
  if (hc.insertRecords) {
    exported = await pushHabitFlowToHealthConnect({
      db,
      userId,
      startDate,
      endDate: cleanEndDate,
      driver: hc,
    });
  }

  const allDays = Array.from(new Set([...sortedTouchedDays, ...workoutDays])).sort();
  await kv.setItem(HEALTH_CONNECT_LAST_SYNC_KEY, syncedAt);

  return {
    daysSynced: allDays.length,
    totalSteps,
    sleepDaysImported,
    weightDaysImported,
    workoutsImported,
    ...(exported ? { exported } : {}),
    earliestDate: allDays[0] ?? null,
    latestDate: allDays[allDays.length - 1] ?? null,
    truncatedTo30Days,
    syncedAt,
  };
}

// ============================================
// OUTBOUND SYNC: HABITFLOW -> HEALTH CONNECT
// (Nutrition, Hydration, Workouts/Walks, Weight — NEVER Steps or Sleep)
// ============================================

const RECORDING_METHOD_MANUAL_ENTRY = 3;

export function mapMealTypeToHealthConnect(mealType: MealType): number {
  switch (mealType) {
    case 'breakfast':
      return 1;
    case 'lunch':
      return 2;
    case 'dinner':
      return 3;
    case 'snack':
    case 'pre_workout':
    case 'post_workout':
    default:
      return 4;
  }
}

export function mapWorkoutToExerciseType(workoutType: WorkoutType, title?: string): number {
  const lower = (title ?? '').toLowerCase();
  if (/\bwalk(ing|s)?\b/.test(lower)) return 79; // WALKING
  if (/\b(run|running|jog|jogging|sprint|5k|10k|marathon)\b/.test(lower)) return 56; // RUNNING
  if (/\b(cycl(e|ing)|bik(e|ing)|spin)\b/.test(lower)) return 8; // BIKING
  if (/\bswim(ming)?\b/.test(lower)) return 75; // SWIMMING_POOL
  if (/\byoga\b/.test(lower)) return 83; // YOGA
  if (/\b(stretch|stretching|mobility|rehab)\b/.test(lower)) return 74; // STRETCHING

  switch (workoutType) {
    case 'cardio':
      return 79; // WALKING (safe general cardio/walk default)
    case 'mobility':
      return 74; // STRETCHING
    case 'sports':
      return 2; // BADMINTON / general sports
    case 'push':
    case 'pull':
    case 'legs':
    case 'upper':
    case 'lower':
    case 'full_body':
    case 'strength':
    default:
      return 70; // STRENGTH_TRAINING
  }
}

function toClientVersion(iso?: string): number {
  const ms = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(ms) && ms > 0 ? Math.floor(ms) : 1;
}

function resolveInterval(baseIso: string | undefined, dateStr: string, durationMinutes: number): {
  startTime: string;
  endTime: string;
} {
  const parsed = baseIso ? Date.parse(baseIso) : NaN;
  const startMs = Number.isFinite(parsed)
    ? parsed
    : Date.parse(`${dateStr.slice(0, 10)}T12:00:00.000Z`);
  const safeDurationMs = Math.max(1, Math.round(durationMinutes)) * 60_000;
  return {
    startTime: new Date(startMs).toISOString(),
    endTime: new Date(startMs + safeDurationMs).toISOString(),
  };
}

function isDateInRange(dateStr: string, startDate: string, endDate: string): boolean {
  const d = dateStr.slice(0, 10);
  return d >= startDate.slice(0, 10) && d <= endDate.slice(0, 10);
}

function buildNutritionRecord(meal: MealLog): HealthConnectWriteRecord {
  const { startTime, endTime } = resolveInterval(meal.loggedAt || meal.createdAt, meal.date, 15);
  return {
    recordType: 'Nutrition',
    startTime,
    endTime,
    name: meal.name.trim() || 'Meal',
    mealType: mapMealTypeToHealthConnect(meal.mealType),
    ...(meal.calories > 0 ? { energy: { value: roundTwo(meal.calories), unit: 'kilocalories' } } : {}),
    ...(meal.proteinG > 0 ? { protein: { value: roundTwo(meal.proteinG), unit: 'grams' } } : {}),
    ...(meal.carbsG > 0
      ? { totalCarbohydrate: { value: roundTwo(meal.carbsG), unit: 'grams' } }
      : {}),
    ...(meal.fatG > 0 ? { totalFat: { value: roundTwo(meal.fatG), unit: 'grams' } } : {}),
    ...(meal.fiberG && meal.fiberG > 0
      ? { dietaryFiber: { value: roundTwo(meal.fiberG), unit: 'grams' } }
      : {}),
    metadata: {
      clientRecordId: `habitflow:meal:${meal.id}`,
      clientRecordVersion: toClientVersion(meal.updatedAt),
      recordingMethod: RECORDING_METHOD_MANUAL_ENTRY,
    },
  };
}

function buildExerciseRecords(workout: WorkoutSession): {
  exercise: HealthConnectWriteRecord;
  calories?: HealthConnectWriteRecord;
} {
  const { startTime, endTime } = resolveInterval(
    workout.createdAt,
    workout.date,
    Math.max(1, workout.durationMinutes || 30)
  );
  const version = toClientVersion(workout.updatedAt);
  const exercise: HealthConnectWriteRecord = {
    recordType: 'ExerciseSession',
    startTime,
    endTime,
    exerciseType: mapWorkoutToExerciseType(workout.workoutType, workout.title),
    title: workout.title.trim() || 'HabitFlow Workout',
    ...(workout.notes?.trim() ? { notes: workout.notes.trim() } : {}),
    metadata: {
      clientRecordId: `habitflow:workout:${workout.id}`,
      clientRecordVersion: version,
      recordingMethod: RECORDING_METHOD_MANUAL_ENTRY,
    },
  };
  const calories: HealthConnectWriteRecord | undefined =
    workout.estimatedCaloriesBurned && workout.estimatedCaloriesBurned > 0
      ? {
          recordType: 'ActiveCaloriesBurned',
          startTime,
          endTime,
          energy: { value: roundTwo(workout.estimatedCaloriesBurned), unit: 'kilocalories' },
          metadata: {
            clientRecordId: `habitflow:calories:${workout.id}`,
            clientRecordVersion: version,
            recordingMethod: RECORDING_METHOD_MANUAL_ENTRY,
          },
        }
      : undefined;
  return { exercise, calories };
}

function hasWritePermission(
  granted: readonly HealthConnectPermission[],
  recordType: HealthConnectWriteRecordType
): boolean {
  return granted.some((p) => p.accessType === 'write' && p.recordType === recordType);
}

export async function pushHabitFlowToHealthConnect({
  db,
  userId,
  startDate,
  endDate,
  driver,
}: PushHealthConnectParams): Promise<PushHealthConnectResult> {
  const empty: PushHealthConnectResult = {
    mealsExported: 0,
    workoutsExported: 0,
    hydrationDaysExported: 0,
    weightDaysExported: 0,
    recordsDeleted: 0,
  };

  const hc = await resolveDriver(driver);
  if (!hc?.insertRecords) return empty;
  if (!(await hc.initialize())) return empty;

  let granted: HealthConnectPermission[] = [...HEALTH_CONNECT_PERMISSIONS];
  if (hc.getGrantedPermissions) {
    try {
      granted = await hc.getGrantedPermissions();
    } catch {
      return empty;
    }
  }

  const canWriteNutrition = hasWritePermission(granted, 'Nutrition');
  const canWriteHydration = hasWritePermission(granted, 'Hydration');
  const canWriteExercise = hasWritePermission(granted, 'ExerciseSession');
  const canWriteCalories = hasWritePermission(granted, 'ActiveCaloriesBurned');
  const canWriteWeight = hasWritePermission(granted, 'Weight');

  if (!canWriteNutrition && !canWriteHydration && !canWriteExercise && !canWriteWeight) {
    return empty;
  }

  const [allMeals, allWorkouts, allDailyLogs] = await Promise.all([
    db.getTable<MealLog>('mealLogs').whereEquals('userId', userId),
    db.getTable<WorkoutSession>('workoutSessions').whereEquals('userId', userId),
    db.getTable<FitnessDailyLog>('fitnessDailyLogs').whereEquals('userId', userId),
  ]);

  const toInsert: HealthConnectWriteRecord[] = [];
  const deletedMealClientIds: string[] = [];
  const deletedWorkoutClientIds: string[] = [];
  const deletedCalorieClientIds: string[] = [];

  let mealsExported = 0;
  let workoutsExported = 0;
  let hydrationDaysExported = 0;
  let weightDaysExported = 0;

  if (canWriteNutrition) {
    for (const meal of allMeals) {
      if (!isDateInRange(meal.date, startDate, endDate)) continue;
      if (meal.deletedAt) {
        deletedMealClientIds.push(`habitflow:meal:${meal.id}`);
        continue;
      }
      toInsert.push(buildNutritionRecord(meal));
      mealsExported += 1;
    }
  }

  if (canWriteExercise) {
    for (const workout of allWorkouts) {
      if (!isDateInRange(workout.date, startDate, endDate)) continue;
      // Never write back workouts originally imported from Health Connect
      if (typeof workout.source === 'string' && workout.source.startsWith('health_connect:')) {
        continue;
      }
      if (workout.deletedAt) {
        deletedWorkoutClientIds.push(`habitflow:workout:${workout.id}`);
        if (canWriteCalories) deletedCalorieClientIds.push(`habitflow:calories:${workout.id}`);
        continue;
      }
      const { exercise, calories } = buildExerciseRecords(workout);
      toInsert.push(exercise);
      if (canWriteCalories && calories) toInsert.push(calories);
      workoutsExported += 1;
    }
  }

  for (const log of allDailyLogs) {
    if (log.deletedAt || !isDateInRange(log.date, startDate, endDate)) continue;
    const day = log.date.slice(0, 10);
    const version = toClientVersion(log.updatedAt);

    if (canWriteHydration && typeof log.waterMl === 'number' && log.waterMl > 0) {
      toInsert.push({
        recordType: 'Hydration',
        startTime: `${day}T00:00:00.000Z`,
        endTime: `${day}T23:59:00.000Z`,
        volume: { value: Math.round(log.waterMl), unit: 'milliliters' },
        metadata: {
          clientRecordId: `habitflow:hydration:${day}`,
          clientRecordVersion: version,
          recordingMethod: RECORDING_METHOD_MANUAL_ENTRY,
        },
      });
      hydrationDaysExported += 1;
    }

    if (canWriteWeight && typeof log.weightKg === 'number' && log.weightKg > 0) {
      toInsert.push({
        recordType: 'Weight',
        time: `${day}T08:00:00.000Z`,
        weight: { value: roundTwo(log.weightKg), unit: 'kilograms' },
        metadata: {
          clientRecordId: `habitflow:weight:${day}`,
          clientRecordVersion: version,
          recordingMethod: RECORDING_METHOD_MANUAL_ENTRY,
        },
      });
      weightDaysExported += 1;
    }
  }

  // Insert in chunks of 100 to respect Health Connect IPC payload limits
  if (toInsert.length > 0) {
    const CHUNK = 100;
    for (let i = 0; i < toInsert.length; i += CHUNK) {
      try {
        await hc.insertRecords(toInsert.slice(i, i + CHUNK));
      } catch {
        // Best-effort chunked write so one bad record doesn't block the rest
      }
    }
  }

  let recordsDeleted = 0;
  if (hc.deleteRecordsByUuids) {
    if (deletedMealClientIds.length > 0) {
      try {
        await hc.deleteRecordsByUuids('Nutrition', [], deletedMealClientIds);
        recordsDeleted += deletedMealClientIds.length;
      } catch {
        // Ignore delete errors if record was never pushed
      }
    }
    if (deletedWorkoutClientIds.length > 0) {
      try {
        await hc.deleteRecordsByUuids('ExerciseSession', [], deletedWorkoutClientIds);
        recordsDeleted += deletedWorkoutClientIds.length;
      } catch {
        // Ignore delete errors if record was never pushed
      }
    }
    if (deletedCalorieClientIds.length > 0) {
      try {
        await hc.deleteRecordsByUuids('ActiveCaloriesBurned', [], deletedCalorieClientIds);
      } catch {
        // Ignore delete errors if record was never pushed
      }
    }
  }

  return {
    mealsExported,
    workoutsExported,
    hydrationDaysExported,
    weightDaysExported,
    recordsDeleted,
  };
}

let autoPushTimer: ReturnType<typeof setTimeout> | null = null;
let suppressAutoPush = false;

export function setHealthConnectAutoPushSuppressed(suppressed: boolean): void {
  suppressAutoPush = suppressed;
}

/**
 * Debounced silent background push to Health Connect whenever a fitness mutation
 * occurs in HabitFlow (meal logged/edited/deleted, workout saved/deleted, water, weight).
 * Covers the last 2 days so late-night / yesterday edits are always mirrored cleanly.
 */
export function scheduleHealthConnectAutoPush(params: {
  db: LocalDatabaseAdapter;
  userId: string;
  dateStr?: string;
  delayMs?: number;
}): void {
  if (suppressAutoPush) return;
  if (autoPushTimer) clearTimeout(autoPushTimer);
  autoPushTimer = setTimeout(() => {
    autoPushTimer = null;
    if (suppressAutoPush) return;
    const endDate = (params.dateStr ?? getIstIsoDate()).slice(0, 10);
    const startDate = shiftIsoDate(endDate, -1);
    void pushHabitFlowToHealthConnect({
      db: params.db,
      userId: params.userId,
      startDate,
      endDate,
    }).catch(() => undefined);
  }, params.delayMs ?? 1500);
}
