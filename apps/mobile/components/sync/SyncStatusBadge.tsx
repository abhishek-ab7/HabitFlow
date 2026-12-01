import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { AlertCircle, Check, CloudOff, RefreshCw } from 'lucide-react-native';
import { useSyncStatusStore } from '@habitflow/controllers';
import { useAppTheme } from '../../theme/ThemeProvider';

export interface SyncStatusBadgeProps {
  onPress?: () => void;
}

export function formatRelativeSyncTime(isoString: string | null): string {
  if (!isoString) return 'Not synced';
  const parsed = Date.parse(isoString);
  if (Number.isNaN(parsed)) return 'Synced';
  const diffSec = Math.max(0, Math.floor((Date.now() - parsed) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function SyncStatusBadge({ onPress }: SyncStatusBadgeProps): React.JSX.Element {
  const isSyncing = useSyncStatusStore((s) => s.isSyncing);
  const lastError = useSyncStatusStore((s) => s.lastError);
  const pendingCount = useSyncStatusStore((s) => s.pendingCount);
  const lastSyncedAt = useSyncStatusStore((s) => s.lastSyncedAt);
  const status = useSyncStatusStore((s) => s.status);
  const { tokens } = useAppTheme();

  let label = lastSyncedAt ? formatRelativeSyncTime(lastSyncedAt) : 'Synced';
  let tint = tokens.success;
  let icon = <Check size={14} color={tokens.success} strokeWidth={2.5} />;

  if (lastError || status === 'error') {
    label = 'Sync error';
    tint = tokens.destructive;
    icon = <AlertCircle size={14} color={tokens.destructive} />;
  } else if (isSyncing || status === 'syncing') {
    label = 'Syncing...';
    tint = tokens.info;
    icon = <RefreshCw size={14} color={tokens.info} />;
  } else if (pendingCount > 0) {
    label = `${pendingCount} pending`;
    tint = tokens.warning;
    icon = <CloudOff size={14} color={tokens.warning} />;
  } else if (status === 'offline') {
    label = 'Offline';
    tint = tokens.mutedForeground;
    icon = <CloudOff size={14} color={tokens.mutedForeground} />;
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`Sync status: ${label}`}
      style={[
        styles.pill,
        {
          backgroundColor: tokens.cardElevated,
          borderColor: tokens.border,
        },
      ]}
    >
      {icon}
      <Text style={[styles.label, { color: tint }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
});
