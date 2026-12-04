import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MobileAppProvider, useMobileApp } from '../services/bootstrap';
import { ThemeProvider, useAppTheme } from '../theme/ThemeProvider';
import { ToastBanner } from '../components/ToastBanner';
import { FinanceVaultProvider } from '../components/security/FinanceVaultProvider';
import { registerHabitFlowWidgets } from '../widgets';
import {
  registerHabitFlowAutomationTasks,
  replayQueuedNativeActions,
} from '../services/headless-tasks';
import { ensureAlertNotificationChannels } from '../services/alert-notifications';

registerHabitFlowWidgets();
registerHabitFlowAutomationTasks();

function RootNavigator(): React.JSX.Element {
  const { isReady, userId, isOfflineDemo } = useMobileApp();
  const { tokens } = useAppTheme();
  const segments = useSegments();
  const router = useRouter();

  const isAuthenticated = Boolean(userId) || isOfflineDemo;
  const firstSegment = segments[0];

  useEffect(() => {
    if (!isReady) return;
    void ensureAlertNotificationChannels();
    void replayQueuedNativeActions();
    const inAuthGroup = firstSegment === '(auth)';
    const inResetFlow = firstSegment === 'auth';

    if (!isAuthenticated && !inAuthGroup && !inResetFlow) {
      router.replace('/(auth)/login');
    } else if (isAuthenticated && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [isReady, isAuthenticated, firstSegment, router]);

  if (!isReady) {
    return (
      <View style={[styles.splash, { backgroundColor: tokens.background }]}>
        <ActivityIndicator size="large" color={tokens.primary} />
        <Text style={[styles.splashTitle, { color: tokens.foreground }]}>HabitFlow</Text>
        <Text style={[styles.splashSub, { color: tokens.mutedForeground }]}>
          Initializing local vault...
        </Text>
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: tokens.background },
        animation: 'fade',
      }}
    >
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="auth/callback" />
      <Stack.Screen name="auth/reset-password" />
      <Stack.Screen name="capture" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="live-coach" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="tasks" />
      <Stack.Screen name="goals" />
      <Stack.Screen name="daily-brief" />
      <Stack.Screen name="sync-status" />
      <Stack.Screen name="settings" />
    </Stack>
  );
}

function FinanceProtectedNavigator(): React.JSX.Element {
  const { userId, isOfflineDemo } = useMobileApp();
  const session = userId ?? (isOfflineDemo ? 'offline-demo' : 'signed-out');
  return (
    <FinanceVaultProvider key={session}>
      <RootNavigator />
      <ToastBanner />
    </FinanceVaultProvider>
  );
}

export default function RootLayout(): React.JSX.Element {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider>
          <MobileAppProvider>
            <FinanceProtectedNavigator />
          </MobileAppProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  splashTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  splashSub: {
    fontSize: 13,
  },
});
