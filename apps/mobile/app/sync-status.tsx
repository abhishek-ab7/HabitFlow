import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowLeft, Database, ShieldCheck } from 'lucide-react-native';
import { useSyncStatusStore } from '@habitflow/controllers';
import { useMobileApp } from '../services/bootstrap';
import { useAppTheme } from '../theme/ThemeProvider';
import { SyncStatusPanel } from '../components/sync/SyncStatusPanel';
import {
  ConflictResolverModal,
  type SyncConflictRecord,
} from '../components/sync/ConflictResolverModal';

export default function SyncStatusScreen(): React.JSX.Element {
  const router = useRouter();
  const { tokens } = useAppTheme();
  const { userId, userEmail, isOfflineDemo, triggerSync } = useMobileApp();
  const syncState = useSyncStatusStore();
  const [activeConflict, setActiveConflict] = useState<SyncConflictRecord | null>(null);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top', 'bottom']}>
      <View style={[styles.header, { borderBottomColor: tokens.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={8} accessibilityLabel="Go back">
          <ArrowLeft size={22} color={tokens.foreground} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: tokens.foreground }]}>Sync & Diagnostics</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <SyncStatusPanel />

        <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <View style={styles.rowHeader}>
            <Database size={18} color={tokens.primary} />
            <Text style={[styles.cardTitle, { color: tokens.foreground }]}>Local SQLite Vault</Text>
          </View>
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            Mode: {isOfflineDemo ? 'Offline Demo (Local Only)' : 'Cloud Bidirectional Sync (27 tables)'}
          </Text>
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            Account: {userEmail ?? (userId ? userId : 'Not signed in')}
          </Text>
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            Last Synced ISO: {syncState.lastSyncedAt ?? 'Never'}
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <View style={styles.rowHeader}>
            <ShieldCheck size={18} color={tokens.success} />
            <Text style={[styles.cardTitle, { color: tokens.foreground }]}>Conflict Resolution</Text>
          </View>
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            {syncState.conflictsCount === 0
              ? 'No unresolved conflicts. Generation counters and timestamps are aligned.'
              : `${syncState.conflictsCount} conflict(s) detected and awaiting resolution.`}
          </Text>
        </View>
      </ScrollView>

      <ConflictResolverModal
        visible={Boolean(activeConflict)}
        conflict={activeConflict}
        onKeepLocal={() => {
          setActiveConflict(null);
          void triggerSync();
        }}
        onKeepServer={() => {
          setActiveConflict(null);
          void triggerSync();
        }}
        onClose={() => setActiveConflict(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 17, fontWeight: '800' },
  spacer: { width: 22 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 6 },
  rowHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  cardTitle: { fontSize: 14, fontWeight: '700' },
  meta: { fontSize: 12, lineHeight: 18 },
});
