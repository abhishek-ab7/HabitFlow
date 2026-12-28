import React, { useEffect } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MobileAppProvider, useMobileApp } from '../services/bootstrap';
import { ThemeProvider, useAppTheme } from '../theme/ThemeProvider';
import { FinanceAccessProvider, useFinanceAccess } from '../components/security/BiometricFinanceGate';
import { ToastBanner } from '../components/ToastBanner';
import { registerHabitFlowWidgets } from '../widgets';
import {
  registerHabitFlowAutomationTasks,
  replayQueuedNativeActions,
} from '../services/headless-tasks';
import { ensureAlertNotificationChannels } from '../services/alert-notifications';
import {
  getPendingSharedPayloads,
  subscribeToSharedPayloads,
} from '../native-modules/android-sms-capture';

registerHabitFlowWidgets();
registerHabitFlowAutomationTasks();

function RootNavigator(): React.JSX.Element {
  const { isReady, userId, isOfflineDemo } = useMobileApp();
  const { tokens } = useAppTheme();
  const segments = useSegments();
  const router = useRouter();

  const { showFinance } = useFinanceAccess();
  const isAuthenticated = Boolean(userId) || isOfflineDemo;
  const segmentList = segments as string[];
  const firstSegment = segmentList[0];
  const secondSegment = segmentList[1];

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

  // Peek-only OS Share-to-Track router: never clear the shared queue here;
  // (tabs)/finance.tsx exclusively consumes and clears getPendingSharedPayloads().
  useEffect(() => {
    if (!isReady || !isAuthenticated || !showFinance || firstSegment === '(auth)') return;
    let active = true;

    const routeToFinanceIfPending = () => {
      void getPendingSharedPayloads()
        .then((payloads) => {
          if (!active || payloads.length === 0) return;
          if (firstSegment !== '(tabs)' || secondSegment !== 'finance') {
            router.push('/(tabs)/finance');
          }
        })
        .catch(() => undefined);
    };

    routeToFinanceIfPending();

    const unsubShare = subscribeToSharedPayloads(() => {
      if (!active) return;
      if (firstSegment !== '(tabs)' || secondSegment !== 'finance') {
        router.push('/(tabs)/finance');
      }
    });

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        routeToFinanceIfPending();
      }
    });

    return () => {
      active = false;
      unsubShare();
      appStateSub.remove();
    };
  }, [isReady, isAuthenticated, showFinance, firstSegment, secondSegment, router]);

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

export default function RootLayout(): React.JSX.Element {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider>
          <MobileAppProvider>
            <FinanceAccessProvider>
              <RootNavigator />
              <ToastBanner />
            </FinanceAccessProvider>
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
