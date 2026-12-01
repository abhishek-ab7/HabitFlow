import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { KeyValueStorageAdapter } from '@habitflow/core';
import { usePomodoroStore } from '@habitflow/controllers';
import {
  BG_POMODORO_STORAGE_KEY,
  POMODORO_NOTIFICATION_CHANNEL_ID,
  cancelScheduledTimerNotification,
  ensurePomodoroNotificationChannel,
  readBackgroundTimerSnapshot,
  restoreAndSyncBackgroundTimer,
  scheduleTimerEndNotification,
  syncBackgroundTimerWithStore,
  type PomodoroNotificationsAdapter,
} from '../background-timer';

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

function createMockNotifications(): {
  adapter: PomodoroNotificationsAdapter;
  setChannel: ReturnType<typeof vi.fn>;
  schedule: ReturnType<typeof vi.fn>;
  cancel: ReturnType<typeof vi.fn>;
} {
  let seq = 0;
  const setChannel = vi.fn(async () => undefined);
  const schedule = vi.fn(async () => `notif-${++seq}`);
  const cancel = vi.fn(async () => undefined);

  const adapter: PomodoroNotificationsAdapter = {
    setNotificationChannelAsync: setChannel,
    scheduleNotificationAsync: schedule,
    cancelScheduledNotificationAsync: cancel,
    AndroidImportance: { HIGH: 4 },
    SchedulableTriggerInputTypes: { DATE: 'date' },
  };
  return { adapter, setChannel, schedule, cancel };
}

describe('background-timer service', () => {
  beforeEach(() => {
    usePomodoroStore.getState().resetStore();
  });

  it('creates Android pomodoro_complete notification channel with HIGH importance', async () => {
    const { adapter, setChannel } = createMockNotifications();
    const ok = await ensurePomodoroNotificationChannel(adapter);

    expect(ok).toBe(true);
    expect(setChannel).toHaveBeenCalledWith(
      POMODORO_NOTIFICATION_CHANNEL_ID,
      expect.objectContaining({
        importance: 4,
        sound: 'default',
        vibrationPattern: expect.any(Array),
      })
    );
  });

  it('persists active endsAt and restores accurately across simulated Android app kill with 0 drift', async () => {
    const kv = createMemoryKv();
    const { adapter, schedule } = createMockNotifications();
    const startMs = 1_760_000_000_000;

    usePomodoroStore.getState().startTimer('task-42', 'Ship Phase 3B', startMs);
    const persisted = await syncBackgroundTimerWithStore(kv, adapter);

    expect(persisted).not.toBeNull();
    expect(persisted?.endsAt).toBe(startMs + 25 * 60 * 1000);
    expect(persisted?.notificationId).toBe('notif-1');
    expect(schedule).toHaveBeenCalledTimes(1);

    // Simulate Android process kill: wipe in-memory Zustand store
    usePomodoroStore.getState().resetStore();
    expect(usePomodoroStore.getState().isRunning).toBe(false);
    expect(usePomodoroStore.getState().activeTaskId).toBeNull();

    // Reopen app 10 minutes later
    const resumeMs = startMs + 10 * 60 * 1000;
    const result = await restoreAndSyncBackgroundTimer(kv, resumeMs, adapter);

    expect(result.restored).toBe(true);
    expect(result.completed).toBe(false);

    const state = usePomodoroStore.getState();
    expect(state.isRunning).toBe(true);
    expect(state.mode).toBe('focus');
    expect(state.timeLeft).toBe(15 * 60);
    expect(state.endsAt).toBe(startMs + 25 * 60 * 1000);
    expect(state.activeTaskId).toBe('task-42');
    expect(state.activeTaskTitle).toBe('Ship Phase 3B');
  });

  it('schedules notification at exact endsAt Date and cancels it on pause or reset', async () => {
    const kv = createMemoryKv();
    const { adapter, schedule, cancel } = createMockNotifications();
    const startMs = 1_760_000_100_000;
    const expectedEndsAt = startMs + 25 * 60 * 1000;

    usePomodoroStore.getState().startTimer('task-7', 'Deep work', startMs);
    await syncBackgroundTimerWithStore(kv, adapter);

    expect(schedule).toHaveBeenCalledWith(
      expect.objectContaining({
        trigger: expect.objectContaining({
          type: 'date',
          date: new Date(expectedEndsAt),
          channelId: POMODORO_NOTIFICATION_CHANNEL_ID,
        }),
      })
    );

    // Pause timer -> sync cancels scheduled notification and clears snapshot
    usePomodoroStore.getState().pauseTimer(startMs + 60_000);
    await syncBackgroundTimerWithStore(kv, adapter);

    expect(cancel).toHaveBeenCalledWith('notif-1');
    expect(await readBackgroundTimerSnapshot(kv)).toBeNull();

    // Direct schedule + explicit cancel on reset
    const notifId = await scheduleTimerEndNotification(expectedEndsAt, 'gym_rest', 'Bench Press', adapter);
    expect(notifId).toBe('notif-2');
    await kv.setItem(
      BG_POMODORO_STORAGE_KEY,
      JSON.stringify({
        endsAt: expectedEndsAt,
        mode: 'gym_rest',
        duration: 90,
        activeTaskId: null,
        activeTaskTitle: 'Rest · Bench Press',
        urgeHabitId: null,
        urgeHabitName: null,
        notificationId: notifId,
      })
    );

    const cancelled = await cancelScheduledTimerNotification(kv, adapter);
    expect(cancelled).toBe(true);
    expect(cancel).toHaveBeenCalledWith('notif-2');
    expect(await readBackgroundTimerSnapshot(kv)).toBeNull();
  });

  it('finalizes expired timer accurately when nowMs > endsAt and clears persisted snapshot', async () => {
    const kv = createMemoryKv();
    const { adapter, cancel } = createMockNotifications();
    const startMs = 1_760_000_200_000;

    usePomodoroStore.getState().startTimer('task-99', 'Finish report', startMs);
    await syncBackgroundTimerWithStore(kv, adapter);

    // Simulate process kill
    usePomodoroStore.getState().resetStore();

    // Reopen 30 minutes later (5 minutes past endsAt)
    const afterExpiryMs = startMs + 30 * 60 * 1000;
    const result = await restoreAndSyncBackgroundTimer(kv, afterExpiryMs, adapter);

    expect(result.restored).toBe(true);
    expect(result.completed).toBe(true);

    const state = usePomodoroStore.getState();
    expect(state.isRunning).toBe(false);
    expect(state.endsAt).toBeNull();
    expect(state.completedSessions).toBe(1);
    expect(state.lastCompletedMode).toBe('focus');
    expect(state.mode).toBe('short_break');
    expect(cancel).toHaveBeenCalledWith('notif-1');
    expect(await readBackgroundTimerSnapshot(kv)).toBeNull();
  });

  it('triggers pendingUrgeReflection when an urge_10m timer expires in background', async () => {
    const kv = createMemoryKv();
    const { adapter } = createMockNotifications();
    const startMs = 1_760_000_500_000;

    usePomodoroStore.getState().startUrgeTimer('habit-quit-1', 'No Sugar', startMs);
    await syncBackgroundTimerWithStore(kv, adapter);

    usePomodoroStore.getState().resetStore();

    const afterExpiryMs = startMs + 11 * 60 * 1000;
    const result = await restoreAndSyncBackgroundTimer(kv, afterExpiryMs, adapter);

    expect(result.restored).toBe(true);
    expect(result.completed).toBe(true);
    const state = usePomodoroStore.getState();
    expect(state.pendingUrgeReflection).toBe(true);
    expect(state.urgeHabitId).toBe('habit-quit-1');
    expect(state.urgeHabitName).toBe('No Sugar');
    expect(state.lastCompletedMode).toBe('urge_10m');
  });
});
