import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, type ButtonVariant } from './Button';

export interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  onCtaPress?: () => void;
  ctaVariant?: ButtonVariant;
  style?: StyleProp<ViewStyle>;
}

export function EmptyState({
  icon,
  title,
  subtitle,
  ctaLabel,
  onCtaPress,
  ctaVariant = 'primary',
  style,
}: EmptyStateProps): React.JSX.Element {
  const { tokens } = useAppTheme();

  return (
    <View style={[styles.container, style]}>
      <View
        style={[
          styles.iconBadge,
          {
            backgroundColor: tokens.cardElevated,
            borderColor: tokens.border,
          },
        ]}
      >
        {icon}
      </View>

      <Text style={[styles.title, { color: tokens.foreground }]}>{title}</Text>

      {subtitle ? (
        <Text style={[styles.subtitle, { color: tokens.mutedForeground }]}>
          {subtitle}
        </Text>
      ) : null}

      {ctaLabel && onCtaPress ? (
        <View style={styles.ctaWrap}>
          <Button label={ctaLabel} onPress={onCtaPress} variant={ctaVariant} size="md" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING['2xl'],
    paddingHorizontal: SPACING.xl,
    gap: SPACING.sm,
  },
  iconBadge: {
    width: 56,
    height: 56,
    borderRadius: RADII.xl,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 300,
  },
  ctaWrap: {
    marginTop: SPACING.sm,
  },
});
