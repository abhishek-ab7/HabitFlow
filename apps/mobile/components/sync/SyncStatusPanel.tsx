import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertCircle, Check, CloudOff, RefreshCw } from 'lucide-react-native';
import { useSyncStatusStore } from '@habitflow/controllers';
import { useMobileApp } from '../../services/bootstrap';
import { useAppTheme } from '../../theme/ThemeProvider';
import { formatRelativeSyncTime } from './SyncStatusBadge';

export function SyncStatusPanel(): React.JSX.Element {
  const isSyncing = useSyncStatusStore((s) => s.isSyncing);
  const status = useSyncStatusStore((s) => s.status);
  const lastSyncedAt = useSyncStatusStore((s) => s.lastSyncedAt);
  const pendingCount = useSyncStatusStore((s) => s.pendingCount);
  const conflictsCount = useSyncStatusStore((s) => s.conflictsCount);
  const lastError = useSyncStatusStore((s) => s.lastError);
  const { triggerSync, isOfflineDemo } = useMobileApp();
  const { tokens } = useAppTheme();

  let title = 'All Synced';
  let tint = tokens.success;
  let icon = <Check size={18} color={tokens.success} strokeWidth={2.5} />;

  if (lastError || status === 'error') {
    title = 'Sync Error';
    tint = tokens.destructive;
    icon = <AlertCircle size={18} color={tokens.destructive} />;
  } else if (isSyncing || status === 'syncing') {
    title = 'Syncing...';
    tint = tokens.info;
    icon = <ActivityIndicator size="small" color={tokens.info} />;
  } else if (isOfflineDemo || status === 'offline') {
    title = isOfflineDemo ? 'Offline Demo Mode' : 'Offline';
    tint = tokens.warning;
    icon = <CloudOff size={18} color={tokens.warning} />;
  } else if (pendingCount > 0) {
    title = `${pendingCount} Changes Pending`;
    tint = tokens.warning;
    icon = <CloudOff size={18} color={tokens.warning} />;
  }

  return (
    <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
      <View style={styles.row}>
        <View style={styles.left}>
          <View style={[styles.iconBox, { backgroundColor: tokens.muted }]}>{icon}</View>
          <View style={styles.meta}>
            <Text style={[styles.title, { color: tokens.foreground }]} numberOfLines={1}>
              {title}
            </Text>
            <Text style={[styles.subtitle, { color: tokens.mutedForeground }]} numberOfLines={1}>
              Last sync: {formatRelativeSyncTime(lastSyncedAt)}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => {
            void triggerSync();
          }}
          disabled={isSyncing || isOfflineDemo}
          accessibilityRole="button"
          accessibilityLabel="Trigger manual sync"
          style={[
            styles.syncBtn,
            {
              backgroundColor: tokens.primary,
              opacity: isSyncing || isOfflineDemo ? 0.5 : 1,
            },
          ]}
        >
          <RefreshCw size={14} color={tokens.primaryForeground} />
          <Text style={[styles.syncBtnText, { color: tokens.primaryForeground }]}>
            {isSyncing ? 'Syncing' : 'Sync'}
          </Text>
        </Pressable>
      </View>

      <View style={[styles.statsRow, { borderTopColor: tokens.border }]}>
        <View style={styles.statItem}>
          <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>Pending</Text>
          <Text style={[styles.statValue, { color: pendingCount > 0 ? tokens.warning : tokens.foreground }]}>
            {pendingCount}
          </Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>Conflicts</Text>
          <Text style={[styles.statValue, { color: conflictsCount > 0 ? tokens.destructive : tokens.foreground }]}>
            {conflictsCount}
          </Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>State</Text>
          <Text style={[styles.statValue, { color: tint }]}>{status}</Text>
        </View>
      </View>

      {lastError ? (
        <View style={[styles.errorBox, { backgroundColor: tokens.muted, borderColor: tokens.destructive }]}>
          <Text style={[styles.errorText, { color: tokens.destructive }]}>{lastError}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
  },
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 10,
  },
  syncBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 10,
    justifyContent: 'space-between',
  },
  statItem: {
    gap: 2,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  statValue: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  errorBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 17,
  },
});
