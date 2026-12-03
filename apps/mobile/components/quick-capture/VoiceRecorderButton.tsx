import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { File } from 'expo-file-system';
import { Mic, Square } from 'lucide-react-native';
import { usePlatform } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import {
  getNativeSpeechModule,
  isAndroidSpeechAvailable,
  type SpeechEventSubscription,
} from '../../native-modules/android-sms-capture/speech';
import { useAppTheme } from '../../theme/ThemeProvider';
import { formatRecordingDuration } from './capture-helpers';

export interface VoiceRecorderButtonProps {
  onTranscribed: (transcript: string) => void;
  disabled?: boolean;
  autoStart?: boolean;
}

export function VoiceRecorderButton({
  onTranscribed,
  disabled = false,
  autoStart = false,
}: VoiceRecorderButtonProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { api, capabilities, sensory, notifier } = usePlatform();

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 250);

  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isNativeListening, setIsNativeListening] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const subsRef = useRef<SpeechEventSubscription[]>([]);
  const autoStartedRef = useRef(false);

  const isRecording = recorderState.isRecording || isNativeListening;
  const nativeSpeechReady = isAndroidSpeechAvailable();
  const isOnline = capabilities.isOnline();

  const clearSpeechSubs = useCallback(() => {
    for (const sub of subsRef.current) {
      sub.remove();
    }
    subsRef.current = [];
  }, []);

  useEffect(() => () => clearSpeechSubs(), [clearSpeechSubs]);

  const startRecording = useCallback(async () => {
    setStatusMessage(null);

    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setStatusMessage('Microphone permission denied. Enable it in Android Settings to use voice.');
        notifier.error('Microphone permission denied');
        return;
      }

      const speechMod = getNativeSpeechModule();
      if (speechMod && nativeSpeechReady) {
        clearSpeechSubs();
        if (speechMod.addListener) {
          subsRef.current = [
            speechMod.addListener('onSpeechPartial', (p) => {
              if (p.transcript) setStatusMessage(`Listening: "${p.transcript}"`);
            }),
            speechMod.addListener('onSpeechResult', (p) => {
              setIsNativeListening(false);
              clearSpeechSubs();
              const text = p.transcript?.trim();
              if (text) {
                setStatusMessage(null);
                sensory.trigger('success');
                onTranscribed(text);
              } else {
                setStatusMessage('No speech recognized. Try speaking clearly.');
              }
            }),
            speechMod.addListener('onSpeechError', (p) => {
              setIsNativeListening(false);
              clearSpeechSubs();
              setStatusMessage(p.message || 'Voice recognition failed. Try again or type below.');
            }),
          ];
        }
        const started = speechMod.startListening('en-IN');
        if (started) {
          setIsNativeListening(true);
          sensory.trigger('tap');
          return;
        }
      }

      if (!capabilities.isOnline()) {
        const msg = 'Voice transcription requires internet or Google Speech services. Type below for offline local parsing.';
        setStatusMessage(msg);
        notifier.info('Offline mode: type to parse locally');
        return;
      }

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });

      await recorder.prepareToRecordAsync();
      recorder.record();
      sensory.trigger('tap');
    } catch {
      setIsNativeListening(false);
      setStatusMessage('Could not start audio recording on this device.');
      notifier.error('Could not start recording');
    }
  }, [capabilities, clearSpeechSubs, nativeSpeechReady, notifier, onTranscribed, recorder, sensory]);

  const stopAndTranscribe = useCallback(async () => {
    if (isNativeListening) {
      getNativeSpeechModule()?.stopListening();
      setIsNativeListening(false);
      return;
    }

    setIsTranscribing(true);
    setStatusMessage(null);
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) {
        setStatusMessage('No audio captured. Please try speaking again.');
        return;
      }

      const audioFile = new File(uri);
      const audioBase64 = await audioFile.base64();
      if (!audioBase64) {
        setStatusMessage('Recorded audio was empty. Try holding for a couple seconds.');
        return;
      }

      const response = await api.transcribeAudio({
        audioBase64,
        mimeType: 'audio/mp4',
      });

      const transcript = response.transcript?.trim();
      if (!transcript) {
        setStatusMessage('Could not recognize speech. Try speaking clearly or typing.');
        return;
      }

      sensory.trigger('success');
      onTranscribed(transcript);
    } catch {
      setStatusMessage('Voice transcription failed. Check connection or type your entry.');
      notifier.error('Voice transcription failed');
    } finally {
      setIsTranscribing(false);
    }
  }, [isNativeListening, recorder, api, sensory, onTranscribed, notifier]);

  const handlePress = useCallback(() => {
    if (disabled || isTranscribing) return;
    if (isRecording) {
      void stopAndTranscribe();
    } else {
      void startRecording();
    }
  }, [disabled, isTranscribing, isRecording, stopAndTranscribe, startRecording]);

  useEffect(() => {
    if (!autoStart) {
      autoStartedRef.current = false;
      return;
    }
    if (autoStartedRef.current || disabled || isTranscribing || isRecording) {
      return;
    }
    autoStartedRef.current = true;
    void startRecording();
  }, [autoStart, disabled, isTranscribing, isRecording, startRecording]);

  const voiceAvailable = nativeSpeechReady || isOnline;
  const bgColor = isRecording
    ? tokens.destructive
    : !voiceAvailable
      ? tokens.secondary
      : tokens.accent;
  const borderColor = isRecording
    ? tokens.destructive
    : !voiceAvailable
      ? tokens.border
      : tokens.primary;
  const fgColor = isRecording
    ? '#ffffff'
    : !voiceAvailable
      ? tokens.mutedForeground
      : tokens.primary;

  return (
    <View style={styles.container}>
      <Pressable
        onPress={handlePress}
        disabled={disabled || isTranscribing}
        accessibilityRole="button"
        accessibilityLabel={isRecording ? 'Stop voice recording' : 'Start voice capture'}
        accessibilityState={{ busy: isTranscribing, disabled: disabled || isTranscribing }}
        android_ripple={{ color: tokens.accent }}
        style={({ pressed }) => [
          styles.button,
          {
            backgroundColor: bgColor,
            borderColor,
            opacity: disabled || isTranscribing ? 0.65 : pressed ? 0.88 : 1,
          },
        ]}
      >
        {isTranscribing ? (
          <>
            <ActivityIndicator size="small" color={fgColor} />
            <Text style={[styles.label, { color: fgColor }]}>Transcribing voice…</Text>
          </>
        ) : isRecording ? (
          <>
            <Square size={15} color={fgColor} fill={fgColor} />
            <Text style={[styles.label, { color: fgColor }]}>
              {isNativeListening
                ? 'Listening… Tap to finish'
                : `Tap to stop · ${formatRecordingDuration(recorderState.durationMillis)}`}
            </Text>
          </>
        ) : (
          <>
            <Mic size={16} color={fgColor} />
            <Text style={[styles.label, { color: fgColor }]}>
              {voiceAvailable ? 'Speak (Voice)' : 'Speak (Offline)'}
            </Text>
          </>
        )}
      </Pressable>

      {statusMessage ? (
        <Text style={[styles.statusText, { color: tokens.mutedForeground }]}>
          {statusMessage}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 6,
  },
  button: {
    minHeight: 44,
    borderRadius: RADII.lg,
    borderWidth: 1.5,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    overflow: 'hidden',
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statusText: {
    fontSize: 12,
    lineHeight: 17,
  },
});
