import React, { useState } from 'react';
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
import { ArrowRight, Globe, Lock, Mail, Sparkles, WifiOff } from 'lucide-react-native';
import {
  requestPasswordResetAndroid,
  signInWithEmail,
  signInWithGoogleAndroid,
  signUpWithEmail,
} from '../../adapters/supabase-client';
import { useMobileApp } from '../../services/bootstrap';
import { useAppTheme } from '../../theme/ThemeProvider';

export default function LoginScreen(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { enterOfflineDemo } = useMobileApp();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleEmailAuth = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg('Please enter both email and password.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      if (mode === 'signin') {
        await signInWithEmail(cleanEmail, password);
      } else {
        await signUpWithEmail(cleanEmail, password);
        setInfoMsg('Account created! Check your email if verification is required.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await signInWithGoogleAndroid();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Sign-In failed');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Enter your email above to receive a reset link.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await requestPasswordResetAndroid(cleanEmail);
      setInfoMsg('Password reset link sent! Open the link on this device.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send reset email');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'android' ? 'height' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.brandBlock}>
            <View style={[styles.logoBadge, { backgroundColor: tokens.primary }]}>
              <Sparkles size={24} color={tokens.primaryForeground} />
            </View>
            <Text style={[styles.brandTitle, { color: tokens.foreground }]}>HabitFlow</Text>
            <Text style={[styles.brandTagline, { color: tokens.mutedForeground }]}>
              Local-first Life OS · Habits, Fitness & Finance
            </Text>
          </View>

          <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
            <View style={[styles.segmentWrap, { backgroundColor: tokens.muted }]}>
              {(['signin', 'signup'] as const).map((tab) => {
                const active = mode === tab;
                return (
                  <Pressable
                    key={tab}
                    onPress={() => {
                      setMode(tab);
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    style={[
                      styles.segmentBtn,
                      active ? { backgroundColor: tokens.cardElevated } : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        { color: active ? tokens.foreground : tokens.mutedForeground },
                      ]}
                    >
                      {tab === 'signin' ? 'Sign In' : 'Create Account'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: tokens.mutedForeground }]}>Email</Text>
              <View style={[styles.inputBox, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
                <Mail size={16} color={tokens.mutedForeground} />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={tokens.mutedForeground}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoComplete="email"
                  style={[styles.input, { color: tokens.foreground }]}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={[styles.label, { color: tokens.mutedForeground }]}>Password</Text>
                {mode === 'signin' ? (
                  <Pressable onPress={() => void handleForgotPassword()} disabled={busy}>
                    <Text style={[styles.linkText, { color: tokens.primary }]}>Forgot password?</Text>
                  </Pressable>
                ) : null}
              </View>
              <View style={[styles.inputBox, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
                <Lock size={16} color={tokens.mutedForeground} />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  placeholderTextColor={tokens.mutedForeground}
                  secureTextEntry
                  autoComplete="password"
                  style={[styles.input, { color: tokens.foreground }]}
                />
              </View>
            </View>

            {errorMsg ? (
              <Text style={[styles.feedback, { color: tokens.destructive }]}>{errorMsg}</Text>
            ) : null}
            {infoMsg ? (
              <Text style={[styles.feedback, { color: tokens.success }]}>{infoMsg}</Text>
            ) : null}

            <Pressable
              onPress={() => void handleEmailAuth()}
              disabled={busy}
              style={[styles.primaryBtn, { backgroundColor: tokens.primary, opacity: busy ? 0.7 : 1 }]}
            >
              {busy ? (
                <ActivityIndicator size="small" color={tokens.primaryForeground} />
              ) : (
                <>
                  <Text style={[styles.primaryBtnText, { color: tokens.primaryForeground }]}>
                    {mode === 'signin' ? 'Sign In' : 'Sign Up'}
                  </Text>
                  <ArrowRight size={16} color={tokens.primaryForeground} />
                </>
              )}
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={[styles.dividerLine, { backgroundColor: tokens.border }]} />
              <Text style={[styles.dividerText, { color: tokens.mutedForeground }]}>or</Text>
              <View style={[styles.dividerLine, { backgroundColor: tokens.border }]} />
            </View>

            <Pressable
              onPress={() => void handleGoogleSignIn()}
              disabled={busy}
              style={[styles.secondaryBtn, { backgroundColor: tokens.background, borderColor: tokens.border }]}
            >
              <Globe size={18} color={tokens.foreground} />
              <Text style={[styles.secondaryBtnText, { color: tokens.foreground }]}>
                Continue with Google
              </Text>
            </Pressable>

            <Pressable
              onPress={enterOfflineDemo}
              disabled={busy}
              style={[styles.demoBtn, { backgroundColor: tokens.muted }]}
            >
              <WifiOff size={16} color={tokens.mutedForeground} />
              <Text style={[styles.demoBtnText, { color: tokens.foreground }]}>
                Continue Offline Demo
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 24 },
  brandBlock: { alignItems: 'center', gap: 8 },
  logoBadge: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  brandTitle: { fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  brandTagline: { fontSize: 13, textAlign: 'center' },
  card: { borderRadius: 22, borderWidth: 1, padding: 18, gap: 14 },
  segmentWrap: { flexDirection: 'row', borderRadius: 12, padding: 4, gap: 4 },
  segmentBtn: { flex: 1, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontSize: 13, fontWeight: '700' },
  fieldGroup: { gap: 6 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 12, fontWeight: '600' },
  linkText: { fontSize: 12, fontWeight: '600' },
  inputBox: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 46, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12 },
  input: { flex: 1, fontSize: 14 },
  feedback: { fontSize: 12, lineHeight: 17 },
  primaryBtn: { height: 48, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 },
  primaryBtnText: { fontSize: 15, fontWeight: '700' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 12 },
  secondaryBtn: { height: 46, borderRadius: 13, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  secondaryBtnText: { fontSize: 14, fontWeight: '700' },
  demoBtn: { height: 44, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  demoBtnText: { fontSize: 13, fontWeight: '600' },
});
