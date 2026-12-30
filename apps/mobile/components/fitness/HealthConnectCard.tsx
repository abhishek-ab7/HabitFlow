import React, { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Activity, CheckCircle2, History, RefreshCw, ShieldCheck } from 'lucide-react-native';
import { getIstIsoDate } from '@habitflow/core';
import {
  getControllersRuntime,
  notifyRuntimeSync,
  resolveRuntimeUserId,
  useFitnessStore,
  usePlatform,
} from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import {
  HEALTH_CONNECT_ALL_HISTORY_DAYS,
  getGrantedHealthConnectPermissions,
  getHealthConnectAvailability,
  getLastHealthConnectSyncAt,
  hasHealthConnectHistoryPermission,
  requestHealthConnectPermissions,
  setHealthConnectAutoPushSuppressed,
  syncHealthConnectDay,
  syncHealthConnectHistory,
  type HealthConnectAvailability,
  type SyncHealthConnectDayResult,
  type SyncHealthConnectHistoryResult,
} from '../../services/health-connect';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, Chip, SectionHeader } from '../ui';

export interface HealthConnectCardProps {
  date?: string;
  onSynced?: (result: SyncHealthConnectDayResult) => void;
  onHistorySynced?: (result: SyncHealthConnectHistoryResult) => void;
}

type HistoryRangeOption = 30 | 90 | typeof HEALTH_CONNECT_ALL_HISTORY_DAYS;

const HISTORY_RANGE_OPTIONS: readonly { label: string; days: HistoryRangeOption }[] = [
  { label: '30d', days: 30 },
  { label: '90d', days: 90 },
  { label: 'All History', days: HEALTH_CONNECT_ALL_HISTORY_DAYS },
] as const;

function formatSyncTime(iso: string | null): string {
  if (!iso) return 'Not synced yet';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? 'Not synced yet'
    : `Last synced ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

export function HealthConnectCard({
  date,
  onSynced,
  onHistorySynced,
}: HealthConnectCardProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { notifier } = usePlatform();
  const loadFitness = useFitnessStore((s) => s.loadFitness);

  const [availability, setAvailability] = useState<HealthConnectAvailability>('unavailable');
  const [hasPermissions, setHasPermissions] = useState(false);
  const [hasHistoryPermission, setHasHistoryPermission] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncingHistory, setSyncingHistory] = useState(false);
  const [historyDays, setHistoryDays] = useState<HistoryRangeOption>(HEALTH_CONNECT_ALL_HISTORY_DAYS);

  const refreshStatus = useCallback(async () => {
    if (Platform.OS !== 'android') {
      setAvailability('unavailable');
      return;
    }
    const status = await getHealthConnectAvailability();
    setAvailability(status);
    if (status === 'available') {
      const granted = await getGrantedHealthConnectPermissions();
      setHasPermissions(granted.length > 0);
      setHasHistoryPermission(hasHealthConnectHistoryPermission(granted));
    }
    try {
      setLastSyncAt(await getLastHealthConnectSyncAt(getControllersRuntime().kv));
    } catch {
      // Runtime not ready yet
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const handleConnect = useCallback(async () => {
    if (connecting) return;
    setConnecting(true);
    try {
      const res = await requestHealthConnectPermissions();
      setHasPermissions(res.granted);
      setHasHistoryPermission(hasHealthConnectHistoryPermission(res.permissions));
      if (res.granted) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        notifier.success('Health Connect permissions granted');
      } else {
        notifier.info('No Health Connect permissions were granted');
      }
    } catch {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      notifier.error('Could not open Health Connect permissions');
    } finally {
      setConnecting(false);
    }
  }, [connecting, notifier]);

  const handleSyncToday = useCallback(async () => {
    if (syncing || syncingHistory) return;
    setSyncing(true);
    try {
      const { db, kv } = getControllersRuntime();
      const result = await syncHealthConnectDay({
        db,
        kv,
        userId: resolveRuntimeUserId(),
        dateStr: date ?? getIstIsoDate(),
      });
      setLastSyncAt(result.syncedAt);
      setHasPermissions(true);
      await loadFitness();
      setHealthConnectAutoPushSuppressed(true);
      try {
        notifyRuntimeSync('fitness');
      } finally {
        setHealthConnectAutoPushSuppressed(false);
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      const parts = [`${result.steps.toLocaleString()} steps`];
      if (result.sleepHours != null) parts.push(`${result.sleepHours}h sleep`);
      if (result.weightKg != null) parts.push(`${result.weightKg} kg`);
      if (result.workoutsImported > 0) parts.push(`${result.workoutsImported} workout(s) in`);
      const exp = result.exported;
      if (exp) {
        const pushed: string[] = [];
        if (exp.mealsExported > 0) pushed.push(`${exp.mealsExported} meal(s)`);
        if (exp.workoutsExported > 0) pushed.push(`${exp.workoutsExported} workout(s)`);
        if (exp.hydrationDaysExported > 0) pushed.push('water');
        if (pushed.length > 0) parts.push(`sent ${pushed.join(', ')}`);
      }
      notifier.success(`Synced: ${parts.join(' · ')}`);
      onSynced?.(result);
    } catch (err) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      notifier.error(err instanceof Error ? err.message : 'Health Connect sync failed');
    } finally {
      setSyncing(false);
    }
  }, [date, loadFitness, notifier, onSynced, syncing, syncingHistory]);

  const handleSyncHistory = useCallback(async () => {
    if (syncing || syncingHistory) return;
    setSyncingHistory(true);
    try {
      const { db, kv } = getControllersRuntime();
      const result = await syncHealthConnectHistory({
        db,
        kv,
        userId: resolveRuntimeUserId(),
        endDateStr: date ?? getIstIsoDate(),
        days: historyDays,
      });
      setLastSyncAt(result.syncedAt);
      setHasPermissions(true);
      await loadFitness();
      setHealthConnectAutoPushSuppressed(true);
      try {
        notifyRuntimeSync('fitness');
      } finally {
        setHealthConnectAutoPushSuppressed(false);
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      const exp = result.exported;
      const exportedTotal =
        (exp?.mealsExported ?? 0) +
        (exp?.workoutsExported ?? 0) +
        (exp?.hydrationDaysExported ?? 0) +
        (exp?.weightDaysExported ?? 0);
      if (result.daysSynced === 0 && exportedTotal === 0) {
        notifier.info(
          result.truncatedTo30Days
            ? 'No data in last 30 days. Tap Permissions to allow full history.'
            : 'No past Health Connect records found in this range'
        );
      } else {
        const parts: string[] = [];
        if (result.daysSynced > 0) {
          parts.push(`pulled ${result.daysSynced}d (${result.totalSteps.toLocaleString()} steps)`);
        }
        if (result.workoutsImported > 0) parts.push(`${result.workoutsImported} workout(s) in`);
        if (exp && exportedTotal > 0) {
          parts.push(`pushed ${exp.mealsExported} meal(s), ${exp.workoutsExported} workout(s)`);
        }
        const suffix = result.truncatedTo30Days
          ? ' (pull capped at 30d — tap Permissions for full history)'
          : '';
        notifier.success(`Synced: ${parts.join(' · ')}${suffix}`);
      }
      onHistorySynced?.(result);
    } catch (err) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      notifier.error(err instanceof Error ? err.message : 'Health Connect history sync failed');
    } finally {
      setSyncingHistory(false);
    }
  }, [date, historyDays, loadFitness, notifier, onHistorySynced, syncing, syncingHistory]);

  const chip =
    availability === 'unavailable'
      ? { label: 'Unavailable', color: tokens.mutedForeground, selected: false }
      : availability === 'update_required'
        ? { label: 'Update Needed', color: tokens.warning, selected: true }
        : hasPermissions
          ? { label: 'Connected', color: tokens.success, selected: true }
          : { label: 'Not Connected', color: tokens.info, selected: false };

  const canInteract = Platform.OS === 'android' && availability === 'available';
  const busy = connecting || syncing || syncingHistory;

  return (
    <Card style={styles.card}>
      <SectionHeader
        title="Android Health Connect"
        subtitle={formatSyncTime(lastSyncAt)}
        action={
          <Chip
            label={chip.label}
            selected={chip.selected}
            color={chip.color}
            icon={
              hasPermissions ? (
                <CheckCircle2 size={13} color={tokens.primaryForeground} />
              ) : (
                <Activity
                  size={13}
                  color={chip.selected ? tokens.primaryForeground : tokens.mutedForeground}
                />
              )
            }
          />
        }
      />
      <View
        style={[
          styles.rationaleBox,
          { backgroundColor: tokens.background, borderColor: tokens.border },
        ]}
      >
        <ShieldCheck size={15} color={tokens.primary} />
        <Text style={[styles.rationaleText, { color: tokens.mutedForeground }]}>
          Reads steps, sleep, weight &amp; workouts from Health Connect, and writes your HabitFlow
          meals (nutrition), water, workouts/walks &amp; weight back so Google Health stays in sync.
          {hasPermissions && !hasHistoryPermission
            ? ' Tap Permissions to grant full history (>30 days).'
            : ''}
        </Text>
      </View>
      <View style={styles.actionsRow}>
        <Button
          label={hasPermissions ? 'Permissions' : 'Connect Health Connect'}
          variant={hasPermissions ? 'secondary' : 'primary'}
          size="sm"
          loading={connecting}
          disabled={!canInteract || syncing || syncingHistory}
          onPress={() => void handleConnect()}
          style={styles.actionBtn}
        />
        <Button
          label="Sync Today"
          variant={hasPermissions ? 'primary' : 'secondary'}
          size="sm"
          loading={syncing}
          disabled={!canInteract || connecting || syncingHistory}
          leftIcon={
            <RefreshCw
              size={14}
              color={hasPermissions ? tokens.primaryForeground : tokens.secondaryForeground}
            />
          }
          onPress={() => void handleSyncToday()}
          style={styles.actionBtn}
        />
      </View>
      <View style={styles.historySection}>
        <View style={styles.rangeRow}>
          {HISTORY_RANGE_OPTIONS.map((opt) => (
            <Chip
              key={opt.days}
              label={opt.label}
              selected={historyDays === opt.days}
              color={tokens.primary}
              onPress={() => setHistoryDays(opt.days)}
            />
          ))}
        </View>
        <Button
          label={
            historyDays === HEALTH_CONNECT_ALL_HISTORY_DAYS
              ? 'Sync All Past Data'
              : `Sync Past ${historyDays} Days`
          }
          variant="secondary"
          size="sm"
          loading={syncingHistory}
          disabled={!canInteract || busy}
          leftIcon={<History size={14} color={tokens.secondaryForeground} />}
          onPress={() => void handleSyncHistory()}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.sm + 2 },
  rationaleBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    padding: SPACING.sm + 2,
    borderRadius: RADII.lg,
    borderWidth: 1,
  },
  rationaleText: { flex: 1, fontSize: 12, lineHeight: 17 },
  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  actionBtn: { flex: 1 },
  historySection: { gap: SPACING.xs + 2, paddingTop: SPACING.xs },
  rangeRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, flexWrap: 'wrap' },
});
