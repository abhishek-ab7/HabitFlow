import { describe, expect, it, vi } from 'vitest';
import type { FitnessDailyLog, KeyValueStorageAdapter, WorkoutSession } from '@habitflow/core';
import { createMemoryDatabaseAdapter } from '@habitflow/storage';
import {
  HEALTH_CONNECT_LAST_SYNC_KEY,
  HEALTH_CONNECT_PERMISSIONS,
  HEALTH_CONNECT_SDK_AVAILABLE,
  getHealthConnectAvailability,
  getLastHealthConnectSyncAt,
  requestHealthConnectPermissions,
  syncHealthConnectDay,
  type HealthConnectDriver,
  type HealthConnectRecordMap,
  type HealthConnectRecordType,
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

  it('exposes availability and permission request wrappers cleanly', async () => {
    const driver = createMockDriver({});
    expect(await getHealthConnectAvailability(driver)).toBe('available');
    expect(await getHealthConnectAvailability(null)).toBe('unavailable');

    const permRes = await requestHealthConnectPermissions(driver);
    expect(permRes.granted).toBe(true);
    expect(permRes.permissions).toEqual(HEALTH_CONNECT_PERMISSIONS);
  });
});
