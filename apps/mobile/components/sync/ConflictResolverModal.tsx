import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, X } from 'lucide-react-native';
import { useAppTheme } from '../../theme/ThemeProvider';

export interface SyncConflictRecord {
  id: string;
  table: string;
  localPayload: Record<string, unknown>;
  remotePayload: Record<string, unknown>;
}

export interface ConflictResolverModalProps {
  visible: boolean;
  conflict: SyncConflictRecord | null;
  onKeepLocal: (conflict: SyncConflictRecord) => void;
  onKeepServer: (conflict: SyncConflictRecord) => void;
  onClose: () => void;
}

export function ConflictResolverModal({
  visible,
  conflict,
  onKeepLocal,
  onKeepServer,
  onClose,
}: ConflictResolverModalProps): React.JSX.Element {
  const { tokens } = useAppTheme();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <View style={[styles.header, { borderBottomColor: tokens.border }]}>
            <View style={styles.titleRow}>
              <AlertTriangle size={18} color={tokens.warning} />
              <Text style={[styles.title, { color: tokens.foreground }]}>Resolve Sync Conflict</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close conflict resolver">
              <X size={20} color={tokens.mutedForeground} />
            </Pressable>
          </View>

          {conflict ? (
            <>
              <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                Table: {conflict.table} · ID: {conflict.id}
              </Text>

              <ScrollView style={styles.diffScroll} contentContainerStyle={styles.diffContent}>
                <View style={[styles.codeBlock, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
                  <Text style={[styles.blockLabel, { color: tokens.primary }]}>Local Version (This Device)</Text>
                  <Text style={[styles.jsonText, { color: tokens.foreground }]}>
                    {JSON.stringify(conflict.localPayload, null, 2)}
                  </Text>
                </View>

                <View style={[styles.codeBlock, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
                  <Text style={[styles.blockLabel, { color: tokens.info }]}>Server Version (Cloud)</Text>
                  <Text style={[styles.jsonText, { color: tokens.foreground }]}>
                    {JSON.stringify(conflict.remotePayload, null, 2)}
                  </Text>
                </View>
              </ScrollView>

              <View style={styles.actions}>
                <Pressable
                  onPress={() => onKeepLocal(conflict)}
                  style={[styles.btn, { backgroundColor: tokens.primary }]}
                >
                  <Text style={[styles.btnText, { color: tokens.primaryForeground }]}>Keep Local</Text>
                </Pressable>
                <Pressable
                  onPress={() => onKeepServer(conflict)}
                  style={[styles.btn, { backgroundColor: tokens.secondary, borderColor: tokens.border, borderWidth: 1 }]}
                >
                  <Text style={[styles.btnText, { color: tokens.secondaryForeground }]}>Keep Server</Text>
                </Pressable>
              </View>
            </>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    maxHeight: '85%',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  meta: {
    fontSize: 12,
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  diffScroll: {
    marginTop: 10,
    paddingHorizontal: 18,
  },
  diffContent: {
    gap: 12,
    paddingBottom: 12,
  },
  codeBlock: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  blockLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  jsonText: {
    fontSize: 11,
    fontFamily: 'monospace',
    lineHeight: 16,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  btn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
