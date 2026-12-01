import React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Check, Sparkles, Wand2, X } from 'lucide-react-native';
import { useQuickCaptureController } from '@habitflow/controllers';
import { useAppTheme } from '../theme/ThemeProvider';

export default function CaptureScreen(): React.JSX.Element {
  const router = useRouter();
  const { tokens } = useAppTheme();
  const ctrl = useQuickCaptureController();

  const enabledCount = ctrl.actions.filter((a) => a.enabled).length;

  const handleCommit = async () => {
    await ctrl.commitActions();
    router.back();
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'android' ? 'height' : undefined}
      >
        <View style={[styles.header, { borderBottomColor: tokens.border }]}>
          <View style={styles.titleRow}>
            <Sparkles size={18} color={tokens.primary} />
            <Text style={[styles.headerTitle, { color: tokens.foreground }]}>Quick Capture</Text>
          </View>
          <Pressable onPress={() => router.back()} hitSlop={8} accessibilityLabel="Close Quick Capture">
            <X size={22} color={tokens.mutedForeground} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={[styles.promptHint, { color: tokens.mutedForeground }]}>
            Example: &quot;Spent 450 on coffee, had 30g protein shake, drank 500ml water, remind me to pay rent&quot;
          </Text>

          <TextInput
            value={ctrl.rawText}
            onChangeText={ctrl.setRawText}
            placeholder="Type anything to log across Finance, Fitness & Tasks..."
            placeholderTextColor={tokens.mutedForeground}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            style={[
              styles.input,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.border,
                color: tokens.foreground,
              },
            ]}
          />

          <Pressable
            onPress={() => void ctrl.parseInput()}
            disabled={ctrl.isParsing || !ctrl.rawText.trim()}
            style={[
              styles.primaryBtn,
              {
                backgroundColor: tokens.primary,
                opacity: ctrl.isParsing || !ctrl.rawText.trim() ? 0.55 : 1,
              },
            ]}
          >
            {ctrl.isParsing ? (
              <ActivityIndicator size="small" color={tokens.primaryForeground} />
            ) : (
              <>
                <Wand2 size={16} color={tokens.primaryForeground} />
                <Text style={[styles.primaryBtnText, { color: tokens.primaryForeground }]}>
                  Parse Entry
                </Text>
              </>
            )}
          </Pressable>

          {ctrl.error ? (
            <Text style={[styles.errorText, { color: tokens.destructive }]}>{ctrl.error}</Text>
          ) : null}

          {ctrl.summary ? (
            <Text style={[styles.summary, { color: tokens.mutedForeground }]}>
              {ctrl.summary} ({ctrl.source ?? 'local'})
            </Text>
          ) : null}

          {ctrl.actions.map((action) => (
            <Pressable
              key={action.id}
              onPress={() => ctrl.toggleAction(action.id)}
              style={[
                styles.actionCard,
                {
                  backgroundColor: tokens.card,
                  borderColor: action.enabled ? tokens.primary : tokens.border,
                },
              ]}
            >
              <View
                style={[
                  styles.checkBox,
                  {
                    backgroundColor: action.enabled ? tokens.primary : 'transparent',
                    borderColor: action.enabled ? tokens.primary : tokens.mutedForeground,
                  },
                ]}
              >
                {action.enabled ? <Check size={14} color={tokens.primaryForeground} strokeWidth={3} /> : null}
              </View>
              <View style={styles.actionInfo}>
                <Text style={[styles.actionKind, { color: tokens.primary }]}>{action.kind.toUpperCase()}</Text>
                <Text style={[styles.actionTitle, { color: tokens.foreground }]}>
                  {'title' in action
                    ? action.title
                    : 'name' in action
                      ? action.name
                      : 'supplementName' in action
                        ? action.supplementName
                        : 'Daily Bio Update'}
                </Text>
              </View>
            </Pressable>
          ))}

          {ctrl.actions.length > 0 ? (
            <Pressable
              onPress={() => void handleCommit()}
              disabled={ctrl.isCommitting || enabledCount === 0}
              style={[
                styles.commitBtn,
                {
                  backgroundColor: tokens.success,
                  opacity: ctrl.isCommitting || enabledCount === 0 ? 0.55 : 1,
                },
              ]}
            >
              {ctrl.isCommitting ? (
                <ActivityIndicator size="small" color={tokens.successForeground} />
              ) : (
                <Text style={[styles.primaryBtnText, { color: tokens.successForeground }]}>
                  Save {enabledCount} Item{enabledCount === 1 ? '' : 's'}
                </Text>
              )}
            </Pressable>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { fontSize: 17, fontWeight: '800' },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  promptHint: { fontSize: 12, lineHeight: 17 },
  input: {
    minHeight: 108,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    fontSize: 15,
  },
  primaryBtn: {
    height: 46,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  commitBtn: {
    height: 48,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primaryBtnText: { fontSize: 14, fontWeight: '700' },
  errorText: { fontSize: 12 },
  summary: { fontSize: 12, fontWeight: '600' },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionInfo: { flex: 1, gap: 2 },
  actionKind: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  actionTitle: { fontSize: 14, fontWeight: '700' },
});
