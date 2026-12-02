import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyRound, Sparkles } from 'lucide-react-native';
import { usePlatform } from '@habitflow/controllers';
import { getByokGeminiKey, setByokGeminiKey } from '../../adapters/direct-gemini-client';
import { useAppTheme } from '../../theme/ThemeProvider';

export function ByokGeminiCard(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { api, notifier } = usePlatform();

  const [keyInput, setKeyInput] = useState('');
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getByokGeminiKey().then((existing) => {
      if (existing) {
        setHasSavedKey(true);
        setKeyInput(existing);
      }
    });
  }, []);

  const handleSave = async () => {
    setBusy(true);
    try {
      await setByokGeminiKey(keyInput);
      const saved = Boolean(keyInput.trim());
      setHasSavedKey(saved);
      notifier.success(saved ? 'Gemini API key saved in SecureStore' : 'Gemini API key cleared');
    } catch {
      notifier.error('Could not save Gemini API key');
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    setBusy(true);
    try {
      const res = await api.personalizeQuote({
        userContext: {
          userName: 'HabitFlow User',
          currentMood: 'motivated',
        },
      });
      if (res) {
        notifier.success('AI connection verified');
      }
    } catch (err) {
      notifier.error(err instanceof Error ? err.message : 'AI test failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
      <View style={styles.titleRow}>
        <Sparkles size={16} color={tokens.primary} />
        <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>
          AI Provider (Optional Gemini Key)
        </Text>
      </View>
      <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
        Used automatically in Offline Demo or when cloud AI is unavailable. Stored encrypted on-device.
      </Text>

      <View style={[styles.inputBox, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
        <KeyRound size={15} color={tokens.mutedForeground} />
        <TextInput
          value={keyInput}
          onChangeText={setKeyInput}
          placeholder={hasSavedKey ? 'AIza... (saved)' : 'Paste Gemini API key (AIza...)'}
          placeholderTextColor={tokens.mutedForeground}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, { color: tokens.foreground }]}
        />
      </View>

      <View style={styles.btnRow}>
        <Pressable
          onPress={() => void handleSave()}
          disabled={busy}
          style={[styles.btn, { backgroundColor: tokens.primary, borderColor: tokens.primary }]}
        >
          <Text style={[styles.btnText, { color: tokens.primaryForeground }]}>
            {keyInput.trim() ? 'Save Key' : 'Clear Key'}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => void handleTest()}
          disabled={busy}
          style={[styles.btn, { backgroundColor: tokens.background, borderColor: tokens.border }]}
        >
          <Text style={[styles.btnText, { color: tokens.foreground }]}>Test AI</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '800' },
  meta: { fontSize: 12, lineHeight: 17 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 42,
  },
  input: { flex: 1, fontSize: 13 },
  btnRow: { flexDirection: 'row', gap: 10 },
  btn: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { fontSize: 13, fontWeight: '700' },
});
