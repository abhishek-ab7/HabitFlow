import React, { useCallback, useEffect, useRef } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Radio, RotateCcw, Sparkles, Wand2, X } from 'lucide-react-native';
import { useQuickCaptureController } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../theme/ThemeProvider';
import { Button, Card, Chip, EmptyState, ScreenHeader } from '../components/ui';
import {
  CAPTURE_QUICK_CHIPS,
  CaptureDraftList,
  VoiceRecorderButton,
  appendTranscriptToText,
} from '../components/quick-capture';

export default function CaptureScreen(): React.JSX.Element {
  const router = useRouter();
  const params = useLocalSearchParams<{
    quickCapture?: string;
    autoVoice?: string;
    amount?: string;
    merchant?: string;
    type?: string;
    eventId?: string;
  }>();
  const { tokens } = useAppTheme();
  const ctrl = useQuickCaptureController();
  const prefilledRef = useRef(false);

  useEffect(() => {
    if (prefilledRef.current) return;
    if (params.quickCapture !== '1' || !params.amount) return;
    prefilledRef.current = true;
    const verb = params.type === 'income' ? 'Received' : 'Spent';
    const merchantPart = params.merchant ? ` at ${params.merchant}` : '';
    const prompt = `${verb} ₹${params.amount}${merchantPart}`;
    ctrl.setRawText(prompt);
    void ctrl.parseInput(prompt);
  }, [params.quickCapture, params.amount, params.merchant, params.type, ctrl]);

  const handleQuickChip = useCallback(
    (prompt: string) => {
      const next = appendTranscriptToText(ctrl.rawText, prompt);
      ctrl.setRawText(next);
    },
    [ctrl]
  );

  const handleTranscribed = useCallback(
    (transcript: string) => {
      const next = appendTranscriptToText(ctrl.rawText, transcript);
      ctrl.setRawText(next);
      void ctrl.parseInput(next);
    },
    [ctrl]
  );

  const handleCommitAll = useCallback(async () => {
    const result = await ctrl.commitActions();
    const totalCommitted =
      result.expensesAdded +
      result.mealsAdded +
      result.workoutsAdded +
      result.supplementsLogged +
      result.tasksAdded +
      (result.bioUpdated ? 1 : 0);
    if (totalCommitted > 0) {
      router.back();
    }
  }, [ctrl, router]);

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: tokens.background }]}
      edges={['top', 'bottom']}
    >
      <KeyboardAvoidingView style={styles.flex} behavior="height">
        <ScreenHeader
          title="10s Universal Capture"
          subtitle="Voice or Hinglish / English multi-domain logger"
          rightAction={
            <Pressable
              onPress={() => router.back()}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close Quick Capture"
              android_ripple={{ color: tokens.accent, borderless: true }}
              style={[
                styles.closeBtn,
                { backgroundColor: tokens.card, borderColor: tokens.border },
              ]}
            >
              <X size={20} color={tokens.foreground} />
            </Pressable>
          }
        />

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.chipsSection}>
            <Text style={[styles.sectionLabel, { color: tokens.mutedForeground }]}>
              Quick examples
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsRow}
            >
              {CAPTURE_QUICK_CHIPS.map((chip) => (
                <Chip
                  key={chip.id}
                  label={chip.label}
                  onPress={() => handleQuickChip(chip.prompt)}
                />
              ))}
            </ScrollView>
          </View>

          <Card style={styles.inputCard}>
            <TextInput
              value={ctrl.rawText}
              onChangeText={ctrl.setRawText}
              placeholder='e.g. "Paid 250 Zomato UPI, drank 500ml water, finish PR review tomorrow"'
              placeholderTextColor={tokens.mutedForeground}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              style={[styles.input, { color: tokens.foreground }]}
            />

            <View style={styles.actionBar}>
              <View style={styles.voiceWrap}>
                <VoiceRecorderButton
                  onTranscribed={handleTranscribed}
                  disabled={ctrl.isParsing || ctrl.isCommitting}
                  autoStart={params.autoVoice === '1'}
                />
              </View>

              <Button
                label="Live Voice"
                variant="secondary"
                size="md"
                onPress={() => router.push('/live-coach')}
                leftIcon={<Radio size={15} color={tokens.primary} />}
              />

              {ctrl.rawText.trim().length > 0 ? (
                <Pressable
                  onPress={ctrl.clear}
                  accessibilityRole="button"
                  accessibilityLabel="Clear capture input"
                  android_ripple={{ color: tokens.accent }}
                  style={[
                    styles.clearBtn,
                    { backgroundColor: tokens.secondary, borderColor: tokens.border },
                  ]}
                >
                  <RotateCcw size={16} color={tokens.mutedForeground} />
                </Pressable>
              ) : null}
            </View>

            <Button
              label="Parse Entry"
              onPress={() => void ctrl.parseInput()}
              disabled={ctrl.isParsing || !ctrl.rawText.trim()}
              loading={ctrl.isParsing}
              fullWidth
              leftIcon={<Wand2 size={16} color={tokens.primaryForeground} />}
            />
          </Card>

          {ctrl.error ? (
            <Text style={[styles.errorText, { color: tokens.destructive }]}>{ctrl.error}</Text>
          ) : null}

          {!!ctrl.actions.length && !!ctrl.reviewNote &&
            <Text style={{ color: tokens.warning }}>{ctrl.reviewNote}</Text>}
          {ctrl.actions.length > 0 ? (
            <CaptureDraftList
              actions={ctrl.actions}
              source={ctrl.source}
              summary={ctrl.summary}
              isCommitting={ctrl.isCommitting}
              onToggleAction={ctrl.toggleAction}
              onCommitAll={() => void handleCommitAll()}
            />
          ) : (
            <EmptyState
              icon={<Sparkles size={24} color={tokens.primary} />}
              title="One sentence, every domain"
              subtitle="Log expenses (₹), meals, water, steps, workouts, and tasks together — works offline with local parsing."
              style={styles.empty}
            />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: RADII.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: SPACING.pagePadding,
    gap: SPACING.md + 2,
    paddingBottom: SPACING['2xl'],
  },
  chipsSection: {
    gap: SPACING.sm,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  chipsRow: {
    gap: SPACING.sm,
    paddingRight: SPACING.md,
  },
  inputCard: {
    gap: SPACING.md,
  },
  input: {
    minHeight: 100,
    fontSize: 15,
    lineHeight: 22,
    padding: 0,
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  voiceWrap: {
    flex: 1,
  },
  clearBtn: {
    width: 44,
    height: 44,
    borderRadius: RADII.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
  },
  empty: {
    paddingVertical: SPACING.xl,
  },
});
