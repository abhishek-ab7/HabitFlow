import type { KeyValueStorageAdapter } from '@habitflow/core';
import { usePomodoroStore, type PomodoroMode } from '@habitflow/controllers';
import { getAutomationNativeModule, readNativePomodoroState } from './automation-bridge';

export const BG_POMODORO_STORAGE_KEY = 'habitflow_bg_pomodoro_v1';
export const POMODORO_NOTIFICATION_CHANNEL_ID = 'pomodoro_complete';

export interface BackgroundPomodoroSnapshot {
  endsAt: number;
  mode: PomodoroMode;
  duration: number;
  activeTaskId: string | null;
  activeTaskTitle: string | null;
  urgeHabitId: string | null;
  urgeHabitName: string | null;
  notificationId: string | null;
}

export interface PomodoroNotificationsAdapter {
  setNotificationChannelAsync: (
    channelId: string,
    channel: { name: string; importance: number; vibrationPattern?: number[]; sound?: string | null }
  ) => Promise<unknown>;
  scheduleNotificationAsync: (request: {
    content: { title: string; body: string; sound?: boolean | string; data?: Record<string, unknown> };
    trigger: { type: unknown; date: Date; channelId?: string };
  }) => Promise<string>;
  cancelScheduledNotificationAsync: (identifier: string) => Promise<void>;
  AndroidImportance?: { HIGH: number };
  SchedulableTriggerInputTypes?: { DATE: unknown };
}

export interface RestoreBackgroundTimerResult {
  restored: boolean;
  completed: boolean;
  snapshot: BackgroundPomodoroSnapshot | null;
}

const VALID_MODES = new Set<PomodoroMode>(['focus', 'short_break', 'long_break', 'starter_2m', 'urge_10m', 'gym_rest']);
let cachedNotifications: PomodoroNotificationsAdapter | null = null;

async function getDefaultNotifications(): Promise<PomodoroNotificationsAdapter | null> {
  if (cachedNotifications) return cachedNotifications;
  try {
    cachedNotifications = (await import('expo-notifications')) as unknown as PomodoroNotificationsAdapter;
    return cachedNotifications;
  } catch {
    return null;
  }
}

function getCompletionCopy(mode: PomodoroMode, title?: string | null): { title: string; body: string } {
  const map: Record<PomodoroMode, { title: string; body: string }> = {
    focus: { title: 'Focus session complete', body: title ? `Finished "${title}". Time for a break.` : 'Time for a short break.' },
    short_break: { title: 'Break is over', body: 'Ready for your next focus block?' },
    long_break: { title: 'Break is over', body: 'Ready for your next focus block?' },
    starter_2m: { title: '2-Min Starter complete', body: title ? `Started "${title}" — keep going!` : 'Momentum unlocked!' },
    urge_10m: { title: '10-Min Urge Surf complete', body: title ? `Check in on "${title}". Did it pass?` : 'Did the urge pass?' },
    gym_rest: { title: 'Rest timer done', body: title ? `Next set ready: ${title}` : 'Time for your next set!' },
  };
  return map[mode];
}

export async function ensurePomodoroNotificationChannel(
  notifications?: PomodoroNotificationsAdapter | null
): Promise<boolean> {
  const api = notifications ?? (await getDefaultNotifications());
  if (!api?.setNotificationChannelAsync) return false;
  try {
    await api.setNotificationChannelAsync(POMODORO_NOTIFICATION_CHANNEL_ID, {
      name: 'Pomodoro & Focus Timers',
      importance: api.AndroidImportance?.HIGH ?? 4,
      vibrationPattern: [0, 250, 200, 250],
      sound: 'default',
    });
    return true;
  } catch {
    return false;
  }
}

export async function scheduleTimerEndNotification(
  endsAt: number,
  mode: PomodoroMode,
  title?: string | null,
  notifications?: PomodoroNotificationsAdapter | null
): Promise<string | null> {
  if (!Number.isFinite(endsAt) || endsAt <= 0) return null;
  const api = notifications ?? (await getDefaultNotifications());
  if (!api?.scheduleNotificationAsync) return null;
  await ensurePomodoroNotificationChannel(api);
  const copy = getCompletionCopy(mode, title);
  try {
    return await api.scheduleNotificationAsync({
      content: { title: copy.title, body: copy.body, sound: true, data: { mode, endsAt } },
      trigger: {
        type: api.SchedulableTriggerInputTypes?.DATE ?? 'date',
        date: new Date(endsAt),
        channelId: POMODORO_NOTIFICATION_CHANNEL_ID,
      },
    });
  } catch {
    return null;
  }
}

export async function readBackgroundTimerSnapshot(
  kv: KeyValueStorageAdapter
): Promise<BackgroundPomodoroSnapshot | null> {
  try {
    const raw = await kv.getItem(BG_POMODORO_STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<BackgroundPomodoroSnapshot>;
    if (typeof p.endsAt !== 'number' || !Number.isFinite(p.endsAt) || typeof p.duration !== 'number' || !Number.isFinite(p.duration) || !p.mode || !VALID_MODES.has(p.mode)) {
      return null;
    }
    return {
      endsAt: p.endsAt,
      mode: p.mode,
      duration: Math.max(1, Math.round(p.duration)),
      activeTaskId: p.activeTaskId ?? null,
      activeTaskTitle: p.activeTaskTitle ?? null,
      urgeHabitId: p.urgeHabitId ?? null,
      urgeHabitName: p.urgeHabitName ?? null,
      notificationId: p.notificationId ?? null,
    };
  } catch {
    return null;
  }
}

export async function persistBackgroundTimerSnapshot(
  kv: KeyValueStorageAdapter,
  snapshot: BackgroundPomodoroSnapshot
): Promise<void> {
  await kv.setItem(BG_POMODORO_STORAGE_KEY, JSON.stringify(snapshot));
}

export async function cancelScheduledTimerNotification(
  kv: KeyValueStorageAdapter,
  notifications?: PomodoroNotificationsAdapter | null
): Promise<boolean> {
  const snapshot = await readBackgroundTimerSnapshot(kv);
  let cancelled = false;
  if (snapshot?.notificationId) {
    const api = notifications ?? (await getDefaultNotifications());
    if (api?.cancelScheduledNotificationAsync) {
      cancelled = await api.cancelScheduledNotificationAsync(snapshot.notificationId).then(() => true, () => false);
    }
  }
  await kv.removeItem(BG_POMODORO_STORAGE_KEY);
  return cancelled;
}

export async function syncBackgroundTimerWithStore(
  kv: KeyValueStorageAdapter,
  notifications?: PomodoroNotificationsAdapter | null
): Promise<BackgroundPomodoroSnapshot | null> {
  const s = usePomodoroStore.getState();
  const nativeMod = getAutomationNativeModule();
  if (!s.isRunning || s.endsAt == null) {
    if (nativeMod) {
      const nativeState = readNativePomodoroState();
      if (s.timeLeft > 0 && s.timeLeft < s.duration && nativeState?.status === 'running') {
        nativeMod.pausePomodoroService();
      } else if (s.timeLeft === 0 || s.timeLeft === s.duration) {
        if (nativeState?.status === 'running' || nativeState?.status === 'paused') {
          nativeMod.stopPomodoroService();
        }
      }
    }
    await cancelScheduledTimerNotification(kv, notifications);
    return null;
  }
  if (nativeMod) {
    const remainingMs = Math.max(1000, s.endsAt - Date.now());
    nativeMod.startPomodoroService(
      s.mode,
      remainingMs,
      s.urgeHabitId ?? '',
      s.urgeHabitName ?? s.activeTaskTitle ?? ''
    );
  }
  const existing = await readBackgroundTimerSnapshot(kv);
  if (existing && existing.endsAt === s.endsAt && existing.mode === s.mode && existing.activeTaskId === s.activeTaskId && existing.notificationId) {
    return existing;
  }
  if (existing?.notificationId) {
    const api = notifications ?? (await getDefaultNotifications());
    await api?.cancelScheduledNotificationAsync(existing.notificationId).catch(() => undefined);
  }
  const notificationId = await scheduleTimerEndNotification(s.endsAt, s.mode, s.activeTaskTitle ?? s.urgeHabitName, notifications);
  const snapshot: BackgroundPomodoroSnapshot = {
    endsAt: s.endsAt,
    mode: s.mode,
    duration: s.duration,
    activeTaskId: s.activeTaskId,
    activeTaskTitle: s.activeTaskTitle,
    urgeHabitId: s.urgeHabitId,
    urgeHabitName: s.urgeHabitName,
    notificationId,
  };
  await persistBackgroundTimerSnapshot(kv, snapshot);
  return snapshot;
}

export async function restoreAndSyncBackgroundTimer(
  kv: KeyValueStorageAdapter,
  nowMs: number = Date.now(),
  notifications?: PomodoroNotificationsAdapter | null
): Promise<RestoreBackgroundTimerResult> {
  const nativeState = readNativePomodoroState();
  if (nativeState?.status === 'completed') {
    usePomodoroStore.setState({ isRunning: false, timeLeft: 0, endsAt: null });
    await cancelScheduledTimerNotification(kv, notifications);
    return { restored: true, completed: true, snapshot: null };
  }
  if (nativeState?.status === 'paused' && typeof nativeState.remainingMs === 'number') {
    usePomodoroStore.setState({
      isRunning: false,
      timeLeft: Math.max(1, Math.ceil(nativeState.remainingMs / 1000)),
      endsAt: null,
    });
    return { restored: true, completed: false, snapshot: null };
  }
  if (nativeState?.status === 'running' && typeof nativeState.endAtMs === 'number' && nativeState.endAtMs > nowMs) {
    usePomodoroStore.setState({
      isRunning: true,
      endsAt: nativeState.endAtMs,
      timeLeft: Math.max(1, Math.ceil((nativeState.endAtMs - nowMs) / 1000)),
      lastTickMs: nowMs,
    });
    return { restored: true, completed: false, snapshot: null };
  }

  const snapshot = await readBackgroundTimerSnapshot(kv);
  if (!snapshot) {
    const current = usePomodoroStore.getState();
    if (current.isRunning) current.syncFromClock(nowMs);
    return { restored: false, completed: false, snapshot: null };
  }
  usePomodoroStore.setState({
    mode: snapshot.mode,
    duration: snapshot.duration,
    timeLeft: Math.max(1, Math.ceil((snapshot.endsAt - nowMs) / 1000)),
    isRunning: true,
    endsAt: snapshot.endsAt,
    lastTickMs: nowMs,
    activeTaskId: snapshot.activeTaskId,
    activeTaskTitle: snapshot.activeTaskTitle,
    urgeHabitId: snapshot.urgeHabitId,
    urgeHabitName: snapshot.urgeHabitName,
    pendingUrgeReflection: false,
  });
  usePomodoroStore.getState().syncFromClock(nowMs);
  if (!usePomodoroStore.getState().isRunning) {
    await cancelScheduledTimerNotification(kv, notifications);
    return { restored: true, completed: true, snapshot };
  }
  return { restored: true, completed: false, snapshot };
}
