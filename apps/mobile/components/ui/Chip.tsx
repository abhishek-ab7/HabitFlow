import React, { useCallback } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { hexWithAlpha } from '../../theme/material-engine';
import { useAppTheme } from '../../theme/ThemeProvider';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  haptic?: boolean;
  icon?: React.ReactNode;
  badge?: string | number;
  color?: string;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function Chip({
  label,
  selected = false,
  onPress,
  disabled = false,
  haptic = true,
  icon,
  badge,
  color,
  style,
  accessibilityLabel,
}: ChipProps): React.JSX.Element {
  const { tokens, material, isDark } = useAppTheme();

  const handlePress = useCallback(() => {
    if (disabled || !onPress) return;
    if (haptic) {
      void Haptics.selectionAsync().catch(() => undefined);
    }
    onPress();
  }, [disabled, onPress, haptic]);

  const activeColor = color ?? tokens.primary;
  const inactiveBg =
    material.styleId === 'material-expressive'
      ? material.surfaces.subtle.backgroundColor
      : material.surfaces.card.backgroundColor;
  const backgroundColor = selected ? activeColor : inactiveBg;
  const borderColor = selected ? activeColor : material.surfaces.card.borderColor;
  const textColor = selected ? tokens.primaryForeground : tokens.foreground;
  const radius = material.radii.chip;

  const content = (
    <View style={styles.inner}>
      {icon ? <View style={styles.iconWrap}>{icon}</View> : null}
      <Text style={[styles.label, { color: textColor }]} numberOfLines={1}>
        {label}
      </Text>
      {badge !== undefined ? (
        <View
          style={[
            styles.badge,
            {
              backgroundColor: selected
                ? 'rgba(0,0,0,0.18)'
                : hexWithAlpha(tokens.muted, isDark ? 0.9 : 0.85),
            },
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              { color: selected ? tokens.primaryForeground : tokens.mutedForeground },
            ]}
          >
            {String(badge)}
          </Text>
        </View>
      ) : null}
    </View>
  );

  if (!onPress) {
    return (
      <View
        style={[
          styles.chip,
          { borderRadius: radius, backgroundColor, borderColor, opacity: disabled ? 0.5 : 1 },
          style,
        ]}
        accessibilityLabel={accessibilityLabel ?? label}
      >
        {content}
      </View>
    );
  }

  return (
    <Pressable
      onPress={handlePress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={accessibilityLabel ?? label}
      android_ripple={{ color: tokens.accent }}
      style={({ pressed }) => [
        styles.chip,
        {
          borderRadius: radius,
          backgroundColor,
          borderColor,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
          transform: pressed && !material.reducedEffects ? [{ scale: 0.97 }] : undefined,
        },
        style,
      ]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 7,
    alignSelf: 'flex-start',
    overflow: 'hidden',
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  badge: {
    borderRadius: RADII.full,
    paddingHorizontal: 6,
    paddingVertical: 1,
    minWidth: 18,
    alignItems: 'center',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
