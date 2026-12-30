import { getAutomationNativeModule, getHandledCaptureStatusMap } from './automation-bridge';
import { getDefaultNotifications } from './alert-notifications';
import * as Background from 'expo-background-task';
import * as Tasks from 'expo-task-manager';
import { getIstIsoDate } from '@habitflow/core';
import { ACTIVE_USER_KV_KEY } from '@habitflow/storage';
import { publishExternalMutation } from '@habitflow/controllers';
import { openAndroidHabitFlowDb } from '../db';
import { getPendingCapturedEvents } from '../native-modules/android-sms-capture';
import { getGrantedHealthConnectPermissions, syncHealthConnectHistory, workoutQueue } from './health-connect';
import { processSmartBackgroundCapture, readPendingPayments } from './sms-capture-bridge';
import { applyActivityRules } from './activity-rules';

const TASK = 'habitflow-auto-capture-v1';
const SOURCE = 'habitflow-automation-owner-v1';
export interface CaptureSettings { owner: string; health: boolean; paymentsSince: number }

export async function getCaptureSettings(owner: string): Promise<CaptureSettings> {
  const raw = await openAndroidHabitFlowDb().kv.getItem(SOURCE);
  const data = raw ? JSON.parse(raw) : null;
  return data?.owner === owner ? data : { owner, health: false, paymentsSince: 0 };
}

export async function disableOtherOwner(owner: string | null) {
  const { kv } = openAndroidHabitFlowDb();
  const raw = await kv.getItem(SOURCE);
  if (raw && JSON.parse(raw).owner !== owner) {
    await kv.removeItem(SOURCE);
    getAutomationNativeModule()?.setPaymentAutomation?.(false);
    try {
      if (await Tasks.isTaskRegisteredAsync(TASK)) await Background.unregisterTaskAsync(TASK);
    } catch {
      // Removing the owner above disables collection even if Android retries this job.
    }
  }
}

export async function configureCapture(settings: CaptureSettings) {
  const { kv } = openAndroidHabitFlowDb();
  if (await kv.getItem(ACTIVE_USER_KV_KEY) !== settings.owner) throw Error('Account changed');
  await kv.setItem(SOURCE, JSON.stringify(settings));
  getAutomationNativeModule()?.setPaymentAutomation?.(!!settings.paymentsSince);
  try {
    const active = await Tasks.isTaskRegisteredAsync(TASK);
    if (settings.health || settings.paymentsSince) {
      if (!active) await Background.registerTaskAsync(TASK, { minimumInterval: 30 });
    } else if (active) await Background.unregisterTaskAsync(TASK);
    return true;
  } catch {
    return false; // Opening the app still processes enabled sources.
  }
}

export async function publishReviewCount(owner: string) {
  const { kv } = openAndroidHabitFlowDb();
  const { getMobileSupabaseClient } = await import('../adapters');
  if (await kv.getItem(ACTIVE_USER_KV_KEY) !== owner) return;
  const count = (await readPendingPayments(kv, owner)).length;
  const workouts = (await workoutQueue(kv, owner)).pending.length;
  const signature = JSON.stringify([count, workouts]);
  const client = getMobileSupabaseClient();
  const key = 'published-review-count:' + owner;
  if ((await kv.getItem(key)) === signature) return;
  const { error } = await client.from('capture_review_counts').upsert({
    user_id: owner, pending_count: count, workout_count: workouts, updated_at: new Date().toISOString(),
  });
  if (!error) await kv.setItem(key, signature);
}

async function run(background: boolean) {
  const { db, kv } = openAndroidHabitFlowDb();
  const owner = await kv.getItem(ACTIVE_USER_KV_KEY);
  if (!owner || owner === 'local-user') return;
  const options = await getCaptureSettings(owner);
  const current = async () => (await kv.getItem(ACTIVE_USER_KV_KEY)) === owner;
  const jobs: Promise<void>[] = [];
  if (options.paymentsSince) jobs.push((async () => {
    const handled = getHandledCaptureStatusMap();
    const messages = (await getPendingCapturedEvents()).filter(m =>
      !handled[m.id] && m.receivedAtMs >= options.paymentsSince);
    if (!messages.length || !await current()) return;
    await processSmartBackgroundCapture({ db, kv, userId: owner, messages,
      notificationsImpl: await getDefaultNotifications() });
  })());
  if (options.health) jobs.push((async () => {
    const grants = await getGrantedHealthConnectPermissions();
    if (!await current()) return;
    if (!grants.length) {
      if (background) return;
      throw Error('Health Connect permissions unavailable');
    }
    if (background && !grants.some(p => p.recordType === 'BackgroundAccessPermission')) return;
    await syncHealthConnectHistory({ db, kv, userId: owner, endDateStr: getIstIsoDate(), days: 2 });
    if (await current()) await publishExternalMutation(db, ['fitnessDailyLogs', 'workoutSessions']);
  })());
  const results = await Promise.allSettled(jobs);
  if (!await current()) return;
  await applyActivityRules(db, owner);
  if (!background && (options.paymentsSince || options.health || await kv.getItem('published-review-count:' + owner)))
    void publishReviewCount(owner).catch(() => undefined);
  if (results.some(r => r.status === 'rejected')) throw Error('Capture incomplete. Retry in Settings.');
}

let running: Promise<void> | undefined;
export function runCapture(background = false) {
  return running ??= run(background).finally(() => { running = undefined; });
}

Tasks.defineTask(TASK, async () => {
  try {
    await runCapture(true);
    return Background.BackgroundTaskResult.Success;
  } catch {
    return Background.BackgroundTaskResult.Failed;
  }
});
