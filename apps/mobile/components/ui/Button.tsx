import React, { useCallback } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  haptic?: boolean;
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
}

const SIZE_STYLES: Record<ButtonSize, { height: number; paddingHorizontal: number; fontSize: number }> = {
  sm: { height: 34, paddingHorizontal: SPACING.md, fontSize: 13 },
  md: { height: 44, paddingHorizontal: SPACING.lg, fontSize: 14 },
  lg: { height: 52, paddingHorizontal: SPACING.xl, fontSize: 16 },
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  haptic = true,
  fullWidth = false,
  leftIcon,
  rightIcon,
  style,
  textStyle,
  accessibilityLabel,
}: ButtonProps): React.JSX.Element {
  const { tokens, material } = useAppTheme();
  const isDisabled = disabled || loading;
  const dims = SIZE_STYLES[size];

  const handlePress = useCallback(() => {
    if (isDisabled) return;
    if (haptic) {
      const styleImpact =
        variant === 'destructive'
          ? Haptics.ImpactFeedbackStyle.Medium
          : Haptics.ImpactFeedbackStyle.Light;
      void Haptics.impactAsync(styleImpact).catch(() => undefined);
    }
    onPress();
  }, [isDisabled, haptic, variant, onPress]);

  const palette = React.useMemo(() => {
    switch (variant) {
      case 'primary':
        return {
          bg: tokens.primary,
          border: tokens.primary,
          fg: tokens.primaryForeground,
          ripple: 'rgba(255,255,255,0.2)',
        };
      case 'secondary':
        return {
          bg: material.surfaces.subtle.backgroundColor,
          border: material.surfaces.card.borderColor,
          fg: tokens.foreground,
          ripple: tokens.accent,
        };
      case 'ghost':
        return {
          bg: 'transparent',
          border: 'transparent',
          fg: tokens.foreground,
          ripple: tokens.accent,
        };
      case 'destructive':
        return {
          bg: tokens.destructive,
          border: tokens.destructive,
          fg: '#ffffff',
          ripple: 'rgba(255,255,255,0.2)',
        };
    }
  }, [variant, tokens, material]);

  const showPrimarySheen = variant === 'primary' && material.specular.enabled && !isDisabled;

  return (
    <Pressable
      onPress={handlePress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      accessibilityLabel={accessibilityLabel ?? label}
      android_ripple={{ color: palette.ripple }}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: dims.height,
          paddingHorizontal: dims.paddingHorizontal,
          borderRadius: material.radii.button,
          backgroundColor: palette.bg,
          borderColor: palette.border,
          opacity: isDisabled ? 0.5 : pressed ? 0.88 : 1,
          transform: pressed && !material.reducedEffects ? [{ scale: 0.98 }] : undefined,
        },
        fullWidth ? styles.fullWidth : undefined,
        style,
      ]}
    >
      {showPrimarySheen ? (
        <View
          pointerEvents="none"
          style={[styles.primarySheen, { backgroundColor: 'rgba(255,255,255,0.28)' }]}
        />
      ) : null}

      {loading ? (
        <ActivityIndicator size="small" color={palette.fg} />
      ) : (
        <View style={styles.content}>
          {leftIcon ? <View style={styles.iconSlot}>{leftIcon}</View> : null}
          <Text
            style={[
              styles.label,
              { color: palette.fg, fontSize: dims.fontSize },
              textStyle,
            ]}
            numberOfLines={1}
          >
            {label}
          </Text>
          {rightIcon ? <View style={styles.iconSlot}>{rightIcon}</View> : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    overflow: 'hidden',
    position: 'relative',
  },
  fullWidth: {
    width: '100%',
  },
  primarySheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  iconSlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontWeight: '700',
    letterSpacing: 0.1,
  },
});
