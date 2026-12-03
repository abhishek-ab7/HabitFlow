import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  PermissionsAndroid,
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
import { Mic, MicOff, Phone, PhoneOff, Radio, RotateCcw, Send, Sparkles, Volume2, X } from 'lucide-react-native';
import { GEMINI_LIVE_VOICES, type GeminiLiveAuth } from '@habitflow/ai-contracts';
import {
  useFinanceStore,
  useFitnessStore,
  useGeminiLiveController,
  useGoalStore,
  useHabitStore,
  usePlatform,
  useTaskStore,
} from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { getByokGeminiKey } from '../adapters/direct-gemini-client';
import { Button, Card, Chip, ScreenHeader } from '../components/ui';
import { createAndroidLiveAudioBridge, isLiveAudioAvailable } from '../services/live-audio-bridge';
import { refreshAllWidgets } from '../services/widget-refresh';
import { useAppTheme } from '../theme/ThemeProvider';

const STATUS_META = {
  idle: { label: 'Ready to talk', hint: 'Tap Start to talk hands-free with your coach' },
  connecting: { label: 'Connecting…', hint: 'Opening Gemini Live duplex session' },
  listening: { label: 'Listening…', hint: 'Speak naturally or interrupt anytime' },
  speaking: { label: 'Coach speaking…', hint: 'Speak to barge in, or wait for reply' },
  error: { label: 'Session error', hint: 'Check API key or network and try again' },
} as const;

export default function LiveCoachScreen(): React.JSX.Element {
  const router = useRouter();
  const { tokens } = useAppTheme();
  const { api, notifier } = usePlatform();
  const [draftText, setDraftText] = useState('');
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const captionsScrollRef = useRef<ScrollView | null>(null);

  const audioBridge = useMemo(() => createAndroidLiveAudioBridge(), []);
  const nativeAudioReady = useMemo(() => isLiveAudioAvailable(), []);

  const resolveAuth = useCallback(async (): Promise<{ auth: GeminiLiveAuth; model?: string }> => {
    const byokKey = await getByokGeminiKey();
    if (byokKey) return { auth: { kind: 'apiKey', apiKey: byokKey } };
    try {
      const res = await api.createLiveToken();
      if (res?.token) return { auth: { kind: 'ephemeralToken', token: res.token }, model: res.model };
    } catch {
      // Fall through to actionable BYOK guidance
    }
    throw new Error(
      'No Gemini Live credentials found. Add your free Gemini API key in Settings -> AI Provider.'
    );
  }, [api]);

  const ctrl = useGeminiLiveController({
    resolveAuth,
    audioBridge,
    onDataMutated: () => {
      void refreshAllWidgets();
    },
  });

  const isActive =
    ctrl.status === 'connecting' || ctrl.status === 'listening' || ctrl.status === 'speaking';

  useEffect(() => {
    const fin = useFinanceStore.getState();
    if (!fin.accounts.length) void fin.loadFinance().catch(() => undefined);
    const hab = useHabitStore.getState();
    if (!hab.habits.length) void hab.loadHabits().catch(() => undefined);
    const fit = useFitnessStore.getState();
    if (!fit.dailyLogs.length && !fit.mealLogs.length) void fit.loadFitness().catch(() => undefined);
    const tsk = useTaskStore.getState();
    if (!tsk.tasks.length) void tsk.loadTasks().catch(() => undefined);
    const gl = useGoalStore.getState();
    if (!gl.goals.length) void gl.loadGoals().catch(() => undefined);
  }, []);

  useEffect(() => {
    captionsScrollRef.current?.scrollToEnd({ animated: true });
  }, [ctrl.transcripts.length]);

  const handleStart = useCallback(async () => {
    setPermissionError(null);
    if (Platform.OS === 'android') {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
        {
          title: 'Microphone Permission',
          message: 'HabitFlow Live Coach needs microphone access for real-time voice conversations.',
          buttonPositive: 'Allow',
          buttonNegative: 'Cancel',
        }
      );
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        setPermissionError('Microphone permission denied. Enable RECORD_AUDIO in Android Settings.');
        notifier.error('Microphone permission required');
        return;
      }
    }
    await ctrl.connect();
  }, [ctrl, notifier]);

  const handleSendText = useCallback(() => {
    const clean = draftText.trim();
    if (!clean || !isActive) return;
    ctrl.sendText(clean);
    setDraftText('');
  }, [ctrl, draftText, isActive]);

  const handleClose = useCallback(() => {
    void ctrl.disconnect();
    router.back();
  }, [ctrl, router]);

  const meta = STATUS_META[ctrl.status];
  const orbColor =
    ctrl.status === 'speaking'
      ? tokens.success
      : ctrl.status === 'listening'
        ? tokens.primary
        : ctrl.status === 'error'
          ? tokens.destructive
          : tokens.mutedForeground;
  const activeError = permissionError ?? ctrl.error;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior="height">
        <ScreenHeader
          title="Live Voice Coach"
          subtitle="Hands-free Gemini Live coaching & instant logging"
          rightAction={
            <Pressable
              onPress={handleClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close Live Voice Coach"
              android_ripple={{ color: tokens.accent, borderless: true }}
              style={[styles.iconBtn, { backgroundColor: tokens.card, borderColor: tokens.border }]}
            >
              <X size={20} color={tokens.foreground} />
            </Pressable>
          }
        />

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Card style={styles.orbCard}>
            <View style={[styles.orbOuter, { borderColor: orbColor, backgroundColor: `${orbColor}1A` }]}>
              <View style={[styles.orbInner, { backgroundColor: orbColor }]}>
                {ctrl.status === 'speaking' ? (
                  <Volume2 size={30} color="#ffffff" />
                ) : isActive ? (
                  <Radio size={30} color="#ffffff" />
                ) : (
                  <Sparkles size={28} color="#ffffff" />
                )}
              </View>
            </View>
            <Text style={[styles.statusTitle, { color: tokens.foreground }]}>{meta.label}</Text>
            <Text style={[styles.statusHint, { color: tokens.mutedForeground }]}>{meta.hint}</Text>
            {!nativeAudioReady ? (
              <Text style={[styles.fallbackNote, { color: tokens.warning }]}>
                Native duplex audio unavailable in this build — text fallback still works.
              </Text>
            ) : null}

            <View style={styles.controlsRow}>
              <View style={styles.flex}>
                <Button
                  label={isActive ? 'End Live Session' : 'Start Live Session'}
                  variant={isActive ? 'destructive' : 'primary'}
                  onPress={() => (isActive ? void ctrl.disconnect() : void handleStart())}
                  loading={ctrl.status === 'connecting'}
                  fullWidth
                  leftIcon={isActive ? <PhoneOff size={16} color="#ffffff" /> : <Phone size={16} color={tokens.primaryForeground} />}
                />
              </View>
              {isActive ? (
                <Button
                  label={ctrl.isMuted ? 'Unmute' : 'Mute'}
                  variant="secondary"
                  onPress={ctrl.toggleMute}
                  leftIcon={ctrl.isMuted ? <MicOff size={16} color={tokens.destructive} /> : <Mic size={16} color={tokens.foreground} />}
                />
              ) : null}
            </View>
          </Card>

          {activeError ? (
            <Card style={[styles.errorCard, { borderColor: tokens.destructive }]}>
              <Text style={[styles.errorText, { color: tokens.destructive }]}>{activeError}</Text>
            </Card>
          ) : null}

          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: tokens.mutedForeground }]}>Coach Voice</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.voiceRow}>
              {GEMINI_LIVE_VOICES.map((voiceName) => (
                <Chip
                  key={voiceName}
                  label={voiceName}
                  selected={ctrl.voice === voiceName}
                  disabled={isActive}
                  onPress={() => ctrl.setVoice(voiceName)}
                />
              ))}
            </ScrollView>
          </View>

          <Card style={styles.captionsCard}>
            <Text style={[styles.sectionLabel, { color: tokens.mutedForeground }]}>Live Captions</Text>
            <ScrollView ref={captionsScrollRef} style={styles.captionsScroll} contentContainerStyle={styles.captionsContent} nestedScrollEnabled>
              {ctrl.transcripts.length === 0 ? (
                <Text style={[styles.emptyCopy, { color: tokens.mutedForeground }]}>
                  Try saying: “How am I doing today?”, “Spent 250 on Zomato”, or “Drank 500ml water”.
                </Text>
              ) : (
                ctrl.transcripts.map((entry) => {
                  const isUser = entry.role === 'user';
                  return (
                    <View
                      key={entry.id}
                      style={[
                        styles.bubble,
                        isUser
                          ? [styles.userBubble, { backgroundColor: tokens.primary }]
                          : [styles.aiBubble, { backgroundColor: tokens.secondary }],
                      ]}
                    >
                      <Text style={[styles.bubbleText, { color: isUser ? tokens.primaryForeground : tokens.foreground }]}>
                        {entry.text}
                      </Text>
                    </View>
                  );
                })
              )}
            </ScrollView>
          </Card>

          {ctrl.actionLog.length > 0 ? (
            <Card style={styles.actionLogCard}>
              <Text style={[styles.sectionLabel, { color: tokens.mutedForeground }]}>Live Action Log</Text>
              {ctrl.actionLog.map((item) => (
                <View key={item.id} style={[styles.actionRow, { borderTopColor: tokens.border }]}>
                  <Text
                    style={[
                      styles.actionText,
                      {
                        color: item.undone ? tokens.mutedForeground : tokens.foreground,
                        textDecorationLine: item.undone ? 'line-through' : 'none',
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {item.label}
                  </Text>
                  <Button
                    label={item.undone ? 'Undone' : 'Undo'}
                    variant="ghost"
                    size="sm"
                    disabled={item.undone}
                    onPress={() => void ctrl.undoAction(item.id)}
                    leftIcon={!item.undone ? <RotateCcw size={13} color={tokens.foreground} /> : undefined}
                  />
                </View>
              ))}
            </Card>
          ) : null}
        </ScrollView>

        <View style={[styles.composer, { borderTopColor: tokens.border, backgroundColor: tokens.card }]}>
          <TextInput
            value={draftText}
            onChangeText={setDraftText}
            placeholder={isActive ? 'Type a message to Live Coach…' : 'Start session to type or speak…'}
            placeholderTextColor={tokens.mutedForeground}
            editable={isActive}
            onSubmitEditing={handleSendText}
            returnKeyType="send"
            style={[styles.composerInput, { color: tokens.foreground, backgroundColor: tokens.background, borderColor: tokens.border }]}
          />
          <Pressable
            onPress={handleSendText}
            disabled={!isActive || !draftText.trim()}
            accessibilityRole="button"
            accessibilityLabel="Send message to Live Coach"
            style={[styles.sendBtn, { backgroundColor: tokens.primary, opacity: !isActive || !draftText.trim() ? 0.45 : 1 }]}
          >
            <Send size={17} color={tokens.primaryForeground} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  iconBtn: { width: 38, height: 38, borderRadius: RADII.lg, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: SPACING.pagePadding, gap: SPACING.md, paddingBottom: SPACING.xl },
  orbCard: { alignItems: 'center', gap: SPACING.sm },
  orbOuter: { width: 96, height: 96, borderRadius: 48, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  orbInner: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  statusTitle: { fontSize: 17, fontWeight: '800' },
  statusHint: { fontSize: 13, textAlign: 'center' },
  fallbackNote: { fontSize: 12, textAlign: 'center', fontWeight: '600' },
  controlsRow: { flexDirection: 'row', gap: SPACING.sm, width: '100%', marginTop: SPACING.xs },
  errorCard: { borderWidth: 1 },
  errorText: { fontSize: 13, fontWeight: '600', lineHeight: 19 },
  section: { gap: SPACING.sm },
  sectionLabel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  voiceRow: { gap: SPACING.sm, paddingRight: SPACING.md },
  captionsCard: { gap: SPACING.sm },
  captionsScroll: { maxHeight: 200 },
  captionsContent: { gap: SPACING.sm },
  emptyCopy: { fontSize: 13, lineHeight: 19 },
  bubble: { maxWidth: '85%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADII.lg },
  userBubble: { alignSelf: 'flex-end' },
  aiBubble: { alignSelf: 'flex-start' },
  bubbleText: { fontSize: 14, lineHeight: 20 },
  actionLogCard: { gap: SPACING.xs },
  actionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm, paddingTop: SPACING.xs, borderTopWidth: StyleSheet.hairlineWidth },
  actionText: { flex: 1, fontSize: 13, fontWeight: '600' },
  composer: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingHorizontal: SPACING.pagePadding, paddingVertical: SPACING.sm, borderTopWidth: 1 },
  composerInput: { flex: 1, minHeight: 42, borderRadius: RADII.lg, borderWidth: 1, paddingHorizontal: SPACING.md, fontSize: 14 },
  sendBtn: { width: 42, height: 42, borderRadius: RADII.lg, alignItems: 'center', justifyContent: 'center' },
});
