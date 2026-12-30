import { describe, expect, it, vi } from 'vitest';
import type { FitnessDailyLog, KeyValueStorageAdapter, MealLog, WorkoutSession } from '@habitflow/core';
import { createMemoryDatabaseAdapter } from '@habitflow/storage';
import {
  HEALTH_CONNECT_ALL_HISTORY_DAYS,
  HEALTH_CONNECT_LAST_SYNC_KEY,
  HEALTH_CONNECT_PERMISSIONS,
  HEALTH_CONNECT_SDK_AVAILABLE,
  getHealthConnectAvailability,
  getLastHealthConnectSyncAt,
  hasHealthConnectHistoryPermission,
  mapMealTypeToHealthConnect,
  mapWorkoutToExerciseType,
  pushHabitFlowToHealthConnect,
  requestHealthConnectPermissions,
  syncHealthConnectDay,
  workoutQueue,
  reviewWorkout,
  syncHealthConnectHistory,
  type HealthConnectDriver,
  type HealthConnectRecordMap,
  type HealthConnectRecordType,
  type HealthConnectWriteRecord,
} from '../health-connect';

function createMemoryKv(): KeyValueStorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function createMockDriver(
  data: Partial<{ [K in HealthConnectRecordType]: HealthConnectRecordMap[K][] }>
): HealthConnectDriver {
  return {
    initialize: vi.fn(async () => true),
    getSdkStatus: vi.fn(async () => HEALTH_CONNECT_SDK_AVAILABLE),
    requestPermission: vi.fn(async (perms) => perms),
    readRecords: vi.fn(async <T extends HealthConnectRecordType>(recordType: T) => ({
      records: (data[recordType] ?? []) as HealthConnectRecordMap[T][],
    })),
    getGrantedPermissions: vi.fn(async () => [...HEALTH_CONNECT_PERMISSIONS]),
  };
}

describe('health-connect service', () => {
  const userId = 'user-android-1';
  const dateStr = '2026-12-01';

  it('imports Steps (8,450), Sleep (7.5h), Weight (72.4 kg), and 1 ExerciseSession on a fresh day with isDirty: true', async () => {
    const db = createMemoryDatabaseAdapter();
    const kv = createMemoryKv();
    const driver = createMockDriver({
      Steps: [
        {
          count: 5200,
          startTime: '2026-12-01T07:00:00.000Z',
          endTime: '2026-12-01T12:00:00.000Z',
        },
        {
          count: 3250,
          startTime: '2026-12-01T14:00:00.000Z',
          endTime: '2026-12-01T19:00:00.000Z',
        },
      ],
      SleepSession: [
        {
          startTime: '2026-12-01T00:00:00.000Z',
          endTime: '2026-12-01T07:30:00.000Z',
        },
      ],
      Weight: [
        {
          time: '2026-12-01T06:00:00.000Z',
          weight: { inKilograms: 72.9 },
        },
        {
          time: '2026-12-01T08:15:00.000Z',
          weight: { inKilograms: 72.4 },
        },
      ],
      ExerciseSession: [
        {
          startTime: '2026-12-01T17:00:00.000Z',
          endTime: '2026-12-01T17:45:00.000Z',
          exerciseType: 56, // RUNNING -> cardio
          title: 'Evening 5K Run',
          notes: 'Felt strong',
          metadata: { id: 'hc-workout-101' },
        },
      ],
    });

    const syncedAt = '2026-12-01T19:30:00.000Z';
    const result = await syncHealthConnectDay({
      db,
      kv,
      userId,
      dateStr,
      driver,
      nowIso: syncedAt,
    });

    expect(result).toEqual({
      steps: 8450,
      sleepHours: 7.5,
      weightKg: 72.4,
      workoutsImported: 1,
      syncedAt,
    });

    const dailyLogs = await db.getTable<FitnessDailyLog>('fitnessDailyLogs').getAll();
    expect(dailyLogs).toHaveLength(1);
    expect(dailyLogs[0]).toMatchObject({
      userId,
      date: dateStr,
      steps: 8450,
      sleepHours: 7.5,
      weightKg: 72.4,
      waterMl: 0,
      isDirty: true,
      generationCounter: 1,
    });

    const workouts = await db.getTable<WorkoutSession>('workoutSessions').getAll();
    expect(workouts).toHaveLength(1);
    expect(workouts[0]).toMatchObject({
      userId,
      date: dateStr,
      title: 'Evening 5K Run',
      workoutType: 'cardio',
      durationMinutes: 45,
      notes: 'Felt strong',
      source: 'health_connect:2026-12-01:hc-workout-101',
      isDirty: true,
      generationCounter: 1,
    });

    expect(await getLastHealthConnectSyncAt(kv)).toBe(syncedAt);
    expect(await kv.getItem(HEALTH_CONNECT_LAST_SYNC_KEY)).toBe(syncedAt);
  });

  it('enforces zero-clobber Math.max for steps while merging missing sleepHours and weightKg and preserving local fields', async () => {
    const db = createMemoryDatabaseAdapter();
    const kv = createMemoryKv();
    const dailyTable = db.getTable<FitnessDailyLog>('fitnessDailyLogs');

    await dailyTable.add({
      id: 'log-existing-1',
      userId,
      date: dateStr,
      steps: 10000,
      waterMl: 2750,
      sleepHours: null,
      weightKg: null,
      lowEnergyMode: true,
      notes: 'Manual marathon walk',
      deletedAt: null,
      isDirty: false,
      generationCounter: 3,
      createdAt: '2026-12-01T06:00:00.000Z',
      updatedAt: '2026-12-01T12:00:00.000Z',
    });

    const driver = createMockDriver({
      Steps: [
        {
          count: 6200,
          startTime: '2026-12-01T07:00:00.000Z',
          endTime: '2026-12-01T18:00:00.000Z',
        },
      ],
      SleepSession: [
        {
          startTime: '2026-12-01T00:15:00.000Z',
          endTime: '2026-12-01T07:15:00.000Z',
        },
      ],
      Weight: [
        {
          time: '2026-12-01T07:30:00.000Z',
          weight: { inKilograms: 71.8 },
        },
      ],
      ExerciseSession: [],
    });

    const result = await syncHealthConnectDay({
      db,
      kv,
      userId,
      dateStr,
      driver,
      nowIso: '2026-12-01T20:00:00.000Z',
    });

    expect(result.steps).toBe(10000);
    expect(result.sleepHours).toBe(7);
    expect(result.weightKg).toBe(71.8);

    const updated = await dailyTable.get('log-existing-1');
    expect(updated).toMatchObject({
      steps: 10000,
      waterMl: 2750,
      sleepHours: 7,
      weightKg: 71.8,
      lowEnergyMode: true,
      notes: 'Manual marathon walk',
      isDirty: true,
      generationCounter: 4,
    });
  });

  it('is idempotent and never duplicates imported workoutSessions on repeated syncs', async () => {
    const db = createMemoryDatabaseAdapter();
    const kv = createMemoryKv();
    const driver = createMockDriver({
      Steps: [
        {
          count: 4000,
          startTime: '2026-12-01T08:00:00.000Z',
          endTime: '2026-12-01T12:00:00.000Z',
        },
      ],
      ExerciseSession: [
        {
          startTime: '2026-12-01T09:00:00.000Z',
          endTime: '2026-12-01T10:00:00.000Z',
          exerciseType: 70, // STRENGTH_TRAINING
          title: 'Upper Body Push',
          metadata: { id: 'hc-ex-555' },
        },
      ],
    });

    const first = await syncHealthConnectDay({
      db,
      kv,
      userId,
      dateStr,
      driver,
      nowIso: '2026-12-01T12:05:00.000Z',
    });
    const second = await syncHealthConnectDay({
      db,
      kv,
      userId,
      dateStr,
      driver,
      nowIso: '2026-12-01T12:10:00.000Z',
    });

    expect(first.workoutsImported).toBe(1);
    expect(second.workoutsImported).toBe(0);

    const workouts = await db.getTable<WorkoutSession>('workoutSessions').getAll();
    expect(workouts).toHaveLength(1);
    expect(workouts[0].source).toBe('health_connect:2026-12-01:hc-ex-555');
  });

  it('does not import an exported workout even with a new Android record ID', async () => {
    const db = createMemoryDatabaseAdapter();
    const driver = createMockDriver({ ExerciseSession: [{
      startTime: '2026-12-01T08:00:00Z', endTime: '2026-12-01T09:00:00Z',
      metadata: { id: 'android-id', clientRecordId: 'habitflow:workout:local' },
    }] });
    const args = { db, kv: createMemoryKv(), userId, driver };
    expect((await syncHealthConnectDay({ ...args, dateStr })).workoutsImported).toBe(0);
    expect((await syncHealthConnectHistory({ ...args, endDateStr: dateStr, days: 2 })).workoutsImported).toBe(0);
  });

  it.each([true, false])('retains the workout review decision on replay (separate = %s)', async separate => {
    const db = createMemoryDatabaseAdapter();
    const kv = createMemoryKv();
    await db.workoutSessions.add({ id: 'manual', date: dateStr, userId, title: 'Gym', workoutType: 'push', durationMinutes: 62 });
    const driver = createMockDriver({ ExerciseSession: [{
      startTime: '2026-12-01T08:00:00Z', endTime: '2026-12-01T09:00:00Z', exerciseType: 70, metadata: { id: 'watch' },
    }] });
    const params = { db, kv, userId, dateStr, driver };
    expect((await syncHealthConnectDay(params)).workoutsImported).toBe(0);
    const { pending } = await workoutQueue(kv, userId);
    expect(pending).toHaveLength(1);
    await reviewWorkout(db, kv, userId, pending[0].id, separate);
    await syncHealthConnectDay(params);
    expect(await db.workoutSessions.getAll()).toHaveLength(separate ? 2 : 1);
    expect((await workoutQueue(kv, userId)).pending).toHaveLength(0);
  });

  it('reports write failures and retries with the same client identity', async () => {
    const db = createMemoryDatabaseAdapter();
    const kv = createMemoryKv();
    const driver = createMockDriver({});
    await syncHealthConnectDay({ db, kv, userId, dateStr, driver });
    const daily = db.getTable<FitnessDailyLog>('fitnessDailyLogs');
    await daily.update((await daily.getAll())[0].id, { waterMl: 350 });
    const calls: HealthConnectWriteRecord[][] = [];
    driver.insertRecords = async records => {
      calls.push(records);
      if (calls.length === 1) throw Error('interrupted');
      return ['ack'];
    };
    const params = { db, userId, driver, startDate: dateStr, endDate: dateStr };
    await expect(pushHabitFlowToHealthConnect(params)).rejects.toThrow(/export/i);
    expect((await pushHabitFlowToHealthConnect(params)).hydrationDaysExported).toBe(1);
    expect(calls[0]).toEqual(calls[1]);
  });

  it('exposes availability and permission request wrappers cleanly', async () => {
    const driver = createMockDriver({});
    expect(await getHealthConnectAvailability(driver)).toBe('available');
    expect(await getHealthConnectAvailability(null)).toBe('unavailable');

    const permRes = await requestHealthConnectPermissions(driver);
    expect(permRes.granted).toBe(true);
    expect(permRes.permissions).toEqual(HEALTH_CONNECT_PERMISSIONS);
    expect(hasHealthConnectHistoryPermission(permRes.permissions)).toBe(true);
  });

  it('syncs multi-day history with pagination, wake-up sleep bucketing, zero-clobber merge, and workout deduplication', async () => {
    const db = createMemoryDatabaseAdapter();
    const kv = createMemoryKv();
    const dailyTable = db.getTable<FitnessDailyLog>('fitnessDailyLogs');

    // Existing manual day with higher steps and existing waterMl
    await dailyTable.add({
      id: 'existing-nov-29',
      userId,
      date: '2026-11-29',
      steps: 11000,
      waterMl: 2500,
      sleepHours: null,
      weightKg: null,
      lowEnergyMode: false,
      notes: null,
      deletedAt: null,
      isDirty: false,
      generationCounter: 2,
      createdAt: '2026-11-29T08:00:00.000Z',
      updatedAt: '2026-11-29T18:00:00.000Z',
    });

    const readRecords = vi.fn(
      async <T extends HealthConnectRecordType>(
        recordType: T,
        opts: { pageToken?: string }
      ): Promise<{ records: HealthConnectRecordMap[T][]; pageToken?: string }> => {
        if (recordType === 'Steps') {
          if (!opts.pageToken) {
            return {
              records: [
                { count: 4000, startTime: '2026-11-28T09:00:00.000Z', endTime: '2026-11-28T12:00:00.000Z' },
                { count: 3500, startTime: '2026-11-28T14:00:00.000Z', endTime: '2026-11-28T18:00:00.000Z' },
              ] as HealthConnectRecordMap[T][],
              pageToken: 'page-2',
            };
          }
          return {
            records: [
              { count: 6000, startTime: '2026-11-29T10:00:00.000Z', endTime: '2026-11-29T16:00:00.000Z' },
            ] as HealthConnectRecordMap[T][],
          };
        }
        if (recordType === 'SleepSession') {
          return {
            records: [
              // Overnight sleep starting Nov 28 23:00 -> ending Nov 29 06:30 attributed to Nov 29
              { startTime: '2026-11-28T23:00:00.000Z', endTime: '2026-11-29T06:30:00.000Z' },
            ] as HealthConnectRecordMap[T][],
          };
        }
        if (recordType === 'Weight') {
          return {
            records: [
              { time: '2026-11-28T07:00:00.000Z', weight: { inKilograms: 73.1 } },
              { time: '2026-11-28T08:00:00.000Z', weight: { inKilograms: 72.8 } },
            ] as HealthConnectRecordMap[T][],
          };
        }
        if (recordType === 'ExerciseSession') {
          return {
            records: [
              {
                startTime: '2026-11-20T07:00:00.000Z',
                endTime: '2026-11-20T08:00:00.000Z',
                exerciseType: 70,
                title: 'Push Day',
                metadata: { id: 'hc-past-1' },
              },
            ] as HealthConnectRecordMap[T][],
          };
        }
        return { records: [] };
      }
    );

    const driver: HealthConnectDriver = {
      initialize: vi.fn(async () => true),
      getSdkStatus: vi.fn(async () => HEALTH_CONNECT_SDK_AVAILABLE),
      requestPermission: vi.fn(async (perms) => perms),
      readRecords,
      getGrantedPermissions: vi.fn(async () => [...HEALTH_CONNECT_PERMISSIONS]),
    };

    const syncedAt = '2026-12-01T10:00:00.000Z';
    const res = await syncHealthConnectHistory({
      db,
      kv,
      userId,
      endDateStr: '2026-12-01',
      days: HEALTH_CONNECT_ALL_HISTORY_DAYS,
      driver,
      nowIso: syncedAt,
    });

    expect(res).toEqual({
      daysSynced: 3, // Nov 20 (workout), Nov 28 (steps+weight), Nov 29 (steps+sleep)
      totalSteps: 13500,
      sleepDaysImported: 1,
      weightDaysImported: 1,
      workoutsImported: 1,
      earliestDate: '2026-11-20',
      latestDate: '2026-11-29',
      truncatedTo30Days: false,
      syncedAt,
    });

    const nov28 = (await dailyTable.whereCompound(['userId', 'date'], [userId, '2026-11-28']))[0];
    expect(nov28).toMatchObject({ steps: 7500, weightKg: 72.8, sleepHours: null });

    const nov29 = await dailyTable.get('existing-nov-29');
    expect(nov29).toMatchObject({ steps: 11000, waterMl: 2500, sleepHours: 7.5 });

    // Re-running is idempotent
    const second = await syncHealthConnectHistory({
      db,
      kv,
      userId,
      endDateStr: '2026-12-01',
      days: HEALTH_CONNECT_ALL_HISTORY_DAYS,
      driver,
      nowIso: '2026-12-01T10:05:00.000Z',
    });
    expect(second.workoutsImported).toBe(0);
    expect((await db.getTable<WorkoutSession>('workoutSessions').getAll())).toHaveLength(1);
  });

  it('caps history sync to 30 days and flags truncatedTo30Days when ReadHealthDataHistory is not granted', async () => {
    const db = createMemoryDatabaseAdapter();
    const kv = createMemoryKv();
    const seenOpts: Array<{ timeRangeFilter: { startTime: string; endTime: string } }> = [];
    const readRecords: HealthConnectDriver['readRecords'] = vi.fn(
      async <T extends HealthConnectRecordType>(
        _recordType: T,
        opts: { timeRangeFilter: { startTime: string; endTime: string } }
      ) => {
        seenOpts.push(opts);
        return { records: [] as HealthConnectRecordMap[T][] };
      }
    );
    const driver: HealthConnectDriver = {
      initialize: vi.fn(async () => true),
      getSdkStatus: vi.fn(async () => HEALTH_CONNECT_SDK_AVAILABLE),
      requestPermission: vi.fn(async (perms) => perms),
      readRecords,
      getGrantedPermissions: vi.fn(async () =>
        HEALTH_CONNECT_PERMISSIONS.filter((p) => p.recordType !== 'ReadHealthDataHistory')
      ),
    };

    const res = await syncHealthConnectHistory({
      db,
      kv,
      userId,
      endDateStr: '2026-12-30',
      days: HEALTH_CONNECT_ALL_HISTORY_DAYS,
      driver,
      nowIso: '2026-12-30T10:00:00.000Z',
    });

    expect(res.truncatedTo30Days).toBe(true);
    expect(seenOpts[0]?.timeRangeFilter.startTime).toBe('2026-11-30T18:30:00.000Z');
    expect(seenOpts[0]?.timeRangeFilter.endTime).toBe('2026-12-30T18:29:59.999Z');
  });

  it('pushes meals (Nutrition), water (Hydration), workouts & walks (ExerciseSession + ActiveCalories), weight, and deletes removed records while NEVER writing Steps or Sleep', async () => {
    const db = createMemoryDatabaseAdapter();
    const mealTable = db.getTable<MealLog>('mealLogs');
    const workoutTable = db.getTable<WorkoutSession>('workoutSessions');
    const dailyTable = db.getTable<FitnessDailyLog>('fitnessDailyLogs');

    await mealTable.add({
      id: 'meal-1',
      userId,
      date: '2026-12-30',
      mealType: 'lunch',
      name: 'Paneer Bhurji & 2 Roti',
      calories: 540,
      proteinG: 32,
      carbsG: 48,
      fatG: 22,
      fiberG: 6,
      quantityMultiplier: 1,
      isJunk: false,
      source: 'manual',
      loggedAt: '2026-12-30T08:00:00.000Z',
      deletedAt: null,
      createdAt: '2026-12-30T08:00:00.000Z',
      updatedAt: '2026-12-30T08:05:00.000Z',
    });

    await mealTable.add({
      id: 'meal-deleted',
      userId,
      date: '2026-12-30',
      mealType: 'snack',
      name: 'Deleted Snack',
      calories: 200,
      proteinG: 5,
      carbsG: 30,
      fatG: 8,
      quantityMultiplier: 1,
      isJunk: true,
      source: 'manual',
      loggedAt: '2026-12-30T10:00:00.000Z',
      deletedAt: '2026-12-30T10:05:00.000Z',
      createdAt: '2026-12-30T10:00:00.000Z',
      updatedAt: '2026-12-30T10:05:00.000Z',
    });

    // HabitFlow walk session -> should map to WALKING (79) + ActiveCaloriesBurned
    await workoutTable.add({
      id: 'wo-walk-1',
      userId,
      date: '2026-12-30',
      title: 'Evening Brisk Walk',
      workoutType: 'cardio',
      durationMinutes: 40,
      estimatedCaloriesBurned: 190,
      exercises: [],
      source: 'manual',
      deletedAt: null,
      createdAt: '2026-12-30T12:30:00.000Z',
      updatedAt: '2026-12-30T13:10:00.000Z',
    });

    // Imported from Health Connect -> MUST NOT be written back
    await workoutTable.add({
      id: 'wo-hc-imported',
      userId,
      date: '2026-12-30',
      title: 'Fitbit Run',
      workoutType: 'cardio',
      durationMinutes: 30,
      exercises: [],
      source: 'health_connect:2026-12-30:ext-99',
      deletedAt: null,
      createdAt: '2026-12-30T06:00:00.000Z',
      updatedAt: '2026-12-30T06:30:00.000Z',
    });

    // Soft-deleted workout -> should be deleted in Health Connect
    await workoutTable.add({
      id: 'wo-deleted',
      userId,
      date: '2026-12-30',
      title: 'Cancelled Gym',
      workoutType: 'push',
      durationMinutes: 45,
      exercises: [],
      source: 'manual',
      deletedAt: '2026-12-30T14:00:00.000Z',
      createdAt: '2026-12-30T13:00:00.000Z',
      updatedAt: '2026-12-30T14:00:00.000Z',
    });

    // Daily log with steps, sleep, water, weight -> ONLY water & weight should be pushed
    await dailyTable.add({
      id: 'daily-1',
      userId,
      date: '2026-12-30',
      steps: 9200,
      sleepHours: 7.5,
      waterMl: 2500,
      weightKg: 71.6,
      deletedAt: null,
      createdAt: '2026-12-30T05:00:00.000Z',
      updatedAt: '2026-12-30T15:00:00.000Z',
    });

    const inserted: HealthConnectWriteRecord[] = [];
    const deletedCalls: Array<{ type: string; clientIds: string[] }> = [];

    const readRecords: HealthConnectDriver['readRecords'] = vi.fn(
      async <T extends HealthConnectRecordType>(_recordType: T) => ({
        records: [] as HealthConnectRecordMap[T][],
      })
    );
    const driver: HealthConnectDriver = {
      initialize: vi.fn(async () => true),
      getSdkStatus: vi.fn(async () => HEALTH_CONNECT_SDK_AVAILABLE),
      requestPermission: vi.fn(async (perms) => perms),
      readRecords,
      insertRecords: vi.fn(async (records: HealthConnectWriteRecord[]) => {
        if (new Set(records.map(r => r.recordType)).size !== 1) throw new Error('All records must have the same type');
        inserted.push(...records);
        return records.map((_r, i: number) => `hc-id-${i}`);
      }),
      deleteRecordsByUuids: vi.fn(async (type, _ids, clientIds) => {
        deletedCalls.push({ type, clientIds });
      }),
      getGrantedPermissions: vi.fn(async () => [...HEALTH_CONNECT_PERMISSIONS]),
    };

    const result = await pushHabitFlowToHealthConnect({
      db,
      userId,
      startDate: '2026-12-30',
      endDate: '2026-12-30',
      driver,
    });

    expect(result).toEqual({
      mealsExported: 1,
      workoutsExported: 1,
      hydrationDaysExported: 1,
      weightDaysExported: 1,
      recordsDeleted: 2,
    });

    // Verify record types written (NO Steps, NO SleepSession)
    const types = inserted.map((r) => r.recordType);
    expect(types).toEqual([
      'Nutrition',
      'ExerciseSession',
      'ActiveCaloriesBurned',
      'Hydration',
      'Weight',
    ]);

    const nutrition = inserted.find((r) => r.recordType === 'Nutrition');
    expect(nutrition).toMatchObject({
      name: 'Paneer Bhurji & 2 Roti',
      mealType: mapMealTypeToHealthConnect('lunch'),
      energy: { value: 540, unit: 'kilocalories' },
      protein: { value: 32, unit: 'grams' },
      totalCarbohydrate: { value: 48, unit: 'grams' },
      totalFat: { value: 22, unit: 'grams' },
      dietaryFiber: { value: 6, unit: 'grams' },
      metadata: expect.objectContaining({ clientRecordId: 'habitflow:meal:meal-1' }),
    });

    const exercise = inserted.find((r) => r.recordType === 'ExerciseSession');
    expect(exercise).toMatchObject({
      exerciseType: 79, // WALKING
      title: 'Evening Brisk Walk',
      metadata: expect.objectContaining({ clientRecordId: 'habitflow:workout:wo-walk-1' }),
    });
    expect(mapWorkoutToExerciseType('push', 'Monday Push Day')).toBe(70);

    // Verify deletes mirrored cleanly
    expect(deletedCalls).toEqual([
      { type: 'Nutrition', clientIds: ['habitflow:meal:meal-deleted'] },
      { type: 'ExerciseSession', clientIds: ['habitflow:workout:wo-deleted'] },
      { type: 'ActiveCaloriesBurned', clientIds: ['habitflow:calories:wo-deleted'] },
    ]);
  });
});
