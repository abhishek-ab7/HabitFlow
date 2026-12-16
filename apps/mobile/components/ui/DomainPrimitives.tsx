import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { DomainKey } from '@habitflow/ui-tokens';
import { hexWithAlpha } from '../../theme/material-engine';
import { useAppTheme } from '../../theme/ThemeProvider';

export interface DomainPlinthProps {
  children: React.ReactNode;
  domain?: DomainKey;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
}

const PLINTH_SIZE: Record<'sm' | 'md' | 'lg', number> = {
  sm: 30,
  md: 36,
  lg: 44,
};

/**
 * Tinted rounded icon plinth adapting its stroke and corner geometry to the active
 * domain signature and material style.
 */
export function DomainPlinth({
  children,
  domain,
  color,
  size = 'md',
  style,
}: DomainPlinthProps): React.JSX.Element {
  const { tokens, material, domainAccents, isDark } = useAppTheme();
  const accent = color ?? (domain ? domainAccents[domain] : tokens.primary);
  const dim = PLINTH_SIZE[size];
  const radius = Math.min(material.radii.subtle, Math.round(dim * 0.36));

  return (
    <View
      style={[
        styles.plinth,
        {
          width: dim,
          height: dim,
          borderRadius: radius,
          backgroundColor: hexWithAlpha(accent, isDark ? 0.18 : 0.12),
          borderColor: hexWithAlpha(accent, isDark ? 0.34 : 0.24),
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export interface DomainBadgeProps {
  label: string;
  domain?: DomainKey;
  color?: string;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Compact domain-tinted micro-pill badge matching web `.domain-badge`.
 */
export function DomainBadge({
  label,
  domain,
  color,
  icon,
  style,
}: DomainBadgeProps): React.JSX.Element {
  const { tokens, material, domainAccents, isDark } = useAppTheme();
  const accent = color ?? (domain ? domainAccents[domain] : tokens.primary);

  return (
    <View
      style={[
        styles.badge,
        {
          borderRadius: material.radii.chip,
          backgroundColor: hexWithAlpha(accent, isDark ? 0.18 : 0.12),
          borderColor: hexWithAlpha(accent, isDark ? 0.34 : 0.24),
        },
        style,
      ]}
    >
      {icon ? <View style={styles.badgeIcon}>{icon}</View> : null}
      <Text style={[styles.badgeLabel, { color: accent }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  plinth: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderWidth: 1,
  },
  badgeIcon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
