import React, { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Activity, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react-native';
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
  getGrantedHealthConnectPermissions,
  getHealthConnectAvailability,
  getLastHealthConnectSyncAt,
  requestHealthConnectPermissions,
  syncHealthConnectDay,
  type HealthConnectAvailability,
  type SyncHealthConnectDayResult,
} from '../../services/health-connect';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, Chip, SectionHeader } from '../ui';

export interface HealthConnectCardProps {
  date?: string;
  onSynced?: (result: SyncHealthConnectDayResult) => void;
}

function formatSyncTime(iso: string | null): string {
  if (!iso) return 'Not synced yet';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? 'Not synced yet'
    : `Last synced ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

export function HealthConnectCard({ date, onSynced }: HealthConnectCardProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { notifier } = usePlatform();
  const loadFitness = useFitnessStore((s) => s.loadFitness);

  const [availability, setAvailability] = useState<HealthConnectAvailability>('unavailable');
  const [hasPermissions, setHasPermissions] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const refreshStatus = useCallback(async () => {
    if (Platform.OS !== 'android') {
      setAvailability('unavailable');
      return;
    }
    const status = await getHealthConnectAvailability();
    setAvailability(status);
    if (status === 'available') {
      setHasPermissions((await getGrantedHealthConnectPermissions()).length > 0);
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
    if (syncing) return;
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
      notifyRuntimeSync('fitness');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      const parts = [`${result.steps.toLocaleString()} steps`];
      if (result.sleepHours != null) parts.push(`${result.sleepHours}h sleep`);
      if (result.weightKg != null) parts.push(`${result.weightKg} kg`);
      if (result.workoutsImported > 0) parts.push(`${result.workoutsImported} workout(s)`);
      notifier.success(`Synced: ${parts.join(' · ')}`);
      onSynced?.(result);
    } catch (err) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      notifier.error(err instanceof Error ? err.message : 'Health Connect sync failed');
    } finally {
      setSyncing(false);
    }
  }, [date, loadFitness, notifier, onSynced, syncing]);

  const chip =
    availability === 'unavailable'
      ? { label: 'Unavailable', color: tokens.mutedForeground, selected: false }
      : availability === 'update_required'
        ? { label: 'Update Needed', color: tokens.warning, selected: true }
        : hasPermissions
          ? { label: 'Connected', color: tokens.success, selected: true }
          : { label: 'Not Connected', color: tokens.info, selected: false };

  const canInteract = Platform.OS === 'android' && availability === 'available';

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
          Reads steps, sleep, weight &amp; workouts on Android. Local steps use zero-clobber
          max-merge so manual logs are never overwritten.
        </Text>
      </View>
      <View style={styles.actionsRow}>
        <Button
          label={hasPermissions ? 'Permissions' : 'Connect Health Connect'}
          variant={hasPermissions ? 'secondary' : 'primary'}
          size="sm"
          loading={connecting}
          disabled={!canInteract || syncing}
          onPress={() => void handleConnect()}
          style={styles.actionBtn}
        />
        <Button
          label="Sync Today"
          variant={hasPermissions ? 'primary' : 'secondary'}
          size="sm"
          loading={syncing}
          disabled={!canInteract || connecting}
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
});
