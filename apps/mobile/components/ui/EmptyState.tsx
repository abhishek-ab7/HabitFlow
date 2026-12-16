import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { SPACING, type DomainKey } from '@habitflow/ui-tokens';
import { hexWithAlpha } from '../../theme/material-engine';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, type ButtonVariant } from './Button';

export interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  domain?: DomainKey;
  ctaLabel?: string;
  onCtaPress?: () => void;
  ctaVariant?: ButtonVariant;
  style?: StyleProp<ViewStyle>;
}

export function EmptyState({
  icon,
  title,
  subtitle,
  domain,
  ctaLabel,
  onCtaPress,
  ctaVariant = 'primary',
  style,
}: EmptyStateProps): React.JSX.Element {
  const { tokens, material, domainAccents, isDark } = useAppTheme();
  const domainAccent = domain ? domainAccents[domain] : undefined;

  return (
    <View style={[styles.container, style]}>
      <View
        style={[
          styles.iconBadge,
          {
            borderRadius: material.radii.card,
            backgroundColor: domainAccent
              ? hexWithAlpha(domainAccent, isDark ? 0.16 : 0.1)
              : material.surfaces.card.backgroundColor,
            borderColor: domainAccent
              ? hexWithAlpha(domainAccent, isDark ? 0.34 : 0.24)
              : material.surfaces.card.borderColor,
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
