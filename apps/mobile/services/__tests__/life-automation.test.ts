import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTIVE_USER_KV_KEY } from '@habitflow/storage';
import { configureCapture, disableOtherOwner, getCaptureSettings, publishReviewCount, runCapture } from '../life-automation';

const mocks = vi.hoisted(() => {
  const kv = new Map<string, string>();
  return {
    kv, sync: vi.fn(), process: vi.fn(), register: vi.fn(), unregister: vi.fn(),
    grant: vi.fn(), messages: vi.fn(), publish: vi.fn(), rules: vi.fn(),
    vault: { db: {}, kv: {
      getItem: async (key: string) => kv.get(key) ?? null,
      setItem: async (key: string, value: string) => { kv.set(key, value); },
      removeItem: async (key: string) => { kv.delete(key); },
    } },
  };
});
vi.mock('../../db', () => ({ openAndroidHabitFlowDb: () => mocks.vault }));
vi.mock('expo-background-task', () => ({ registerTaskAsync: mocks.register, unregisterTaskAsync: mocks.unregister }));
vi.mock('expo-task-manager', () => ({ isTaskRegisteredAsync: async () => true, defineTask: vi.fn() }));
vi.mock('@habitflow/controllers', () => ({ publishExternalMutation: vi.fn() }));
vi.mock('../activity-rules', () => ({ applyActivityRules: mocks.rules }));
vi.mock('../alert-notifications', () => ({ getDefaultNotifications: async () => null }));
vi.mock('../automation-bridge', () => ({
  getAutomationNativeModule: () => null, getHandledCaptureStatusMap: () => ({ done: 'dismissed' }),
}));
vi.mock('../../native-modules/android-sms-capture', () => ({ getPendingCapturedEvents: mocks.messages }));
vi.mock('../health-connect', () => ({
  syncHealthConnectHistory: mocks.sync, getGrantedHealthConnectPermissions: mocks.grant,
  workoutQueue: async () => ({ pending: [{ notes: 'private workout' }] }),
}));
vi.mock('../sms-capture-bridge', () => ({
  processSmartBackgroundCapture: mocks.process,
  readPendingPayments: async () => [{ title: 'private merchant' }],
}));
vi.mock('../../adapters', () => ({
  getMobileSupabaseClient: () => ({ from: () => ({ upsert: mocks.publish }) }),
}));

describe('Android capture lifecycle', () => {
  const owner = 'one';
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.kv.clear();
    mocks.kv.set(ACTIVE_USER_KV_KEY, owner);
    mocks.publish.mockResolvedValue({ error: null });
  });

  it('uses foreground fallback and coalesces overlapping resume requests', async () => {
    await configureCapture({ owner, health: true, paymentsSince: 0 });
    mocks.grant.mockResolvedValue([{ recordType: 'Steps' }]);
    await runCapture(true);
    expect(mocks.sync).not.toHaveBeenCalled();
    await Promise.all([runCapture(), runCapture()]);
    expect(mocks.sync).toHaveBeenCalledTimes(1);
    mocks.grant.mockResolvedValue([{ recordType: 'BackgroundAccessPermission' }, { recordType: 'Steps' }]);
    await runCapture(true);
    expect(mocks.sync).toHaveBeenCalledTimes(2);
    mocks.grant.mockResolvedValue([]);
    await expect(runCapture()).rejects.toThrow('Capture incomplete');
    expect(mocks.sync).toHaveBeenCalledTimes(2);
  });

  it('only processes unhandled alerts after opt-in and stops on sign-out', async () => {
    await configureCapture({ owner, health: false, paymentsSince: 100 });
    const fresh = { id: 'new', receivedAtMs: 101 };
    mocks.messages.mockResolvedValue([{ id: 'old', receivedAtMs: 99 }, { id: 'done', receivedAtMs: 103 }, fresh]);
    await runCapture(true);
    expect(mocks.process).toHaveBeenCalledWith(expect.objectContaining({ messages: [fresh], userId: owner }));
    await disableOtherOwner(null);
    expect(mocks.unregister).toHaveBeenCalledOnce();
    mocks.kv.set(ACTIVE_USER_KV_KEY, 'second');
    await runCapture(true);
    expect((await getCaptureSettings(owner)).paymentsSince).toBe(0);
    expect(mocks.process).toHaveBeenCalledOnce();
    await expect(configureCapture({ owner, health: false, paymentsSince: 3 })).rejects.toThrow('Account changed');
  });

  it('retries a failed count update without sharing draft contents', async () => {
    mocks.publish.mockResolvedValueOnce({ error: 'offline' });
    await publishReviewCount(owner);
    await publishReviewCount(owner);
    await publishReviewCount(owner);
    expect(mocks.publish).toHaveBeenCalledTimes(2);
    expect(mocks.publish).toHaveBeenLastCalledWith({
      user_id: owner, pending_count: 1, workout_count: 1, updated_at: expect.any(String),
    });
  });
});
