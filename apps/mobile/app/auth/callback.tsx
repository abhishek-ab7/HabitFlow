import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { applyAuthSessionFromUrl } from '../../adapters/supabase-client';
import { useAppTheme } from '../../theme/ThemeProvider';

WebBrowser.maybeCompleteAuthSession?.();

export default function OAuthCallbackScreen(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const incomingUrl = Linking.useURL();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const finishSignIn = async () => {
      try {
        const url = incomingUrl ?? (await Linking.getInitialURL());
        if (!url) {
          if (active) router.replace('/(auth)/login');
          return;
        }
        const result = await applyAuthSessionFromUrl(url);
        if (!active) return;
        if (result.ok) {
          router.replace('/(tabs)');
        } else {
          setErrorMsg(result.error ?? 'Could not complete sign-in.');
        }
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not complete sign-in.');
        }
      }
    };
    void finishSignIn();
    return () => {
      active = false;
    };
  }, [incomingUrl, router]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top', 'bottom']}>
      <View style={styles.center}>
        {errorMsg ? (
          <>
            <Text style={[styles.errorText, { color: tokens.destructive }]}>{errorMsg}</Text>
            <Pressable
              onPress={() => router.replace('/(auth)/login')}
              style={[styles.btn, { backgroundColor: tokens.primary }]}
            >
              <Text style={[styles.btnText, { color: tokens.primaryForeground }]}>Back to Sign In</Text>
            </Pressable>
          </>
        ) : (
          <>
            <ActivityIndicator size="large" color={tokens.primary} />
            <Text style={[styles.subText, { color: tokens.mutedForeground }]}>
              Completing Google sign-in...
            </Text>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 14,
  },
  subText: { fontSize: 14 },
  errorText: { fontSize: 14, textAlign: 'center' },
  btn: {
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  btnText: { fontSize: 14, fontWeight: '700' },
});
