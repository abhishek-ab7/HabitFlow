import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Lock } from 'lucide-react-native';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button } from '../ui';
import { useFinanceVault } from './FinanceVaultProvider';

export function BiometricFinanceGate({
  children,
  compact = false,
}: {
  children: React.ReactNode;
  compact?: boolean;
}): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { preference, canViewFinance, busy, unlock, retry } = useFinanceVault();
  const [authError, setAuthError] = useState<string | null>(null);

  if (canViewFinance) return <>{children}</>;

  const content = (
    <View style={[styles.panel, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
      {preference === 'loading' ? (
        <ActivityIndicator color={tokens.primary} accessibilityLabel="Checking Finance Vault" />
      ) : (
        <>
          <Lock size={26} color={tokens.primary} />
          <Text accessibilityRole="header" style={[styles.title, { color: tokens.foreground }]}>
            {preference === 'error' ? 'Finance Vault unavailable' : 'Finance Vault locked'}
          </Text>
          <Text style={[styles.description, { color: tokens.mutedForeground }]}>
            {preference === 'error'
              ? 'HabitFlow could not read your vault setting.'
              : 'Use a fingerprint, face unlock, or your Android screen lock to continue.'}
          </Text>
          {authError ? (
            <Text accessibilityLiveRegion="polite" style={[styles.description, { color: tokens.destructive }]}>
              {authError}
            </Text>
          ) : null}
          <Button
            label={preference === 'error' ? 'Try again' : 'Unlock Finance Vault'}
            onPress={() => void (preference === 'error' ? retry() : unlock().then(setAuthError))}
            loading={busy}
            size="lg"
            fullWidth
          />
        </>
      )}
    </View>
  );

  return compact ? content : (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.center}>
      {content}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  center: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.pagePadding,
  },
  panel: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    alignItems: 'center',
    gap: SPACING.md,
    borderWidth: 1,
    borderRadius: RADII.xl,
    padding: SPACING.lg,
  },
  title: { fontSize: 19, fontWeight: '800', textAlign: 'center' },
  description: { fontSize: 14, textAlign: 'center' },
});
