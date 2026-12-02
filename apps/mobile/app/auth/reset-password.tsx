import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { ArrowLeft, CheckCircle2, KeyRound, Lock } from 'lucide-react-native';
import {
  handleResetPasswordDeepLink,
  updatePasswordAndroid,
} from '../../adapters/supabase-client';
import { useAppTheme } from '../../theme/ThemeProvider';

export default function ResetPasswordScreen(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const incomingUrl = Linking.useURL();

  const [sessionReady, setSessionReady] = useState(false);
  const [checkingLink, setCheckingLink] = useState(true);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const processLink = async () => {
      try {
        const urlToParse = incomingUrl ?? (await Linking.getInitialURL());
        if (urlToParse) {
          const result = await handleResetPasswordDeepLink(urlToParse);
          if (active) {
            if (result.ok) {
              setSessionReady(true);
            } else {
              setErrorMsg(result.error ?? 'Invalid or expired reset link.');
            }
          }
        }
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Invalid or expired reset link.');
        }
      } finally {
        if (active) setCheckingLink(false);
      }
    };
    void processLink();
    return () => {
      active = false;
    };
  }, [incomingUrl]);

  const handleSubmit = async () => {
    if (newPassword.length < 8) {
      setErrorMsg('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await updatePasswordAndroid(newPassword);
      setDone(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.replace('/(auth)/login')} style={styles.backBtn}>
          <ArrowLeft size={20} color={tokens.foreground} />
          <Text style={[styles.backText, { color: tokens.foreground }]}>Back to Sign In</Text>
        </Pressable>
      </View>

      <View style={styles.body}>
        <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <View style={[styles.iconBadge, { backgroundColor: tokens.muted }]}>
            {done ? (
              <CheckCircle2 size={24} color={tokens.success} />
            ) : (
              <KeyRound size={24} color={tokens.primary} />
            )}
          </View>

          <Text style={[styles.title, { color: tokens.foreground }]}>
            {done ? 'Password Updated' : 'Reset Password'}
          </Text>
          <Text style={[styles.subtitle, { color: tokens.mutedForeground }]}>
            {done
              ? 'Your HabitFlow password has been updated. You can now continue into your workspace.'
              : 'Enter a new password for your HabitFlow account.'}
          </Text>

          {checkingLink ? (
            <ActivityIndicator size="small" color={tokens.primary} style={styles.spinner} />
          ) : done ? (
            <Pressable
              onPress={() => router.replace('/(tabs)')}
              style={[styles.primaryBtn, { backgroundColor: tokens.primary }]}
            >
              <Text style={[styles.primaryBtnText, { color: tokens.primaryForeground }]}>
                Open HabitFlow
              </Text>
            </Pressable>
          ) : (
            <>
              <View style={[styles.inputBox, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
                <Lock size={16} color={tokens.mutedForeground} />
                <TextInput
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="New password (min 8 chars)"
                  placeholderTextColor={tokens.mutedForeground}
                  secureTextEntry
                  style={[styles.input, { color: tokens.foreground }]}
                />
              </View>

              <View style={[styles.inputBox, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
                <Lock size={16} color={tokens.mutedForeground} />
                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Confirm new password"
                  placeholderTextColor={tokens.mutedForeground}
                  secureTextEntry
                  style={[styles.input, { color: tokens.foreground }]}
                />
              </View>

              {!sessionReady && !errorMsg ? (
                <Text style={[styles.hint, { color: tokens.mutedForeground }]}>
                  Open the password reset link from your email to verify this session.
                </Text>
              ) : null}

              {errorMsg ? (
                <Text style={[styles.errorText, { color: tokens.destructive }]}>{errorMsg}</Text>
              ) : null}

              <Pressable
                onPress={() => void handleSubmit()}
                disabled={saving}
                style={[styles.primaryBtn, { backgroundColor: tokens.primary, opacity: saving ? 0.7 : 1 }]}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={tokens.primaryForeground} />
                ) : (
                  <Text style={[styles.primaryBtnText, { color: tokens.primaryForeground }]}>
                    Update Password
                  </Text>
                )}
              </Pressable>
            </>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600',
  },
  body: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  iconBadge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  spinner: {
    marginVertical: 12,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  input: {
    flex: 1,
    fontSize: 14,
  },
  hint: {
    fontSize: 12,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 17,
  },
  primaryBtn: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
