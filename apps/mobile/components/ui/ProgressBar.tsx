import React, { useEffect, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { RADII, SPACING, type DomainKey } from '@habitflow/ui-tokens';
import { hexWithAlpha } from '../../theme/material-engine';
import { useAppTheme } from '../../theme/ThemeProvider';

export type ProgressSemanticTone =
  | 'primary'
  | 'success'
  | 'warning'
  | 'destructive'
  | 'info';

export interface ProgressBarProps {
  /** Value between 0 and 100 (automatically clamped). */
  progress: number;
  tone?: ProgressSemanticTone;
  domain?: DomainKey;
  color?: string;
  height?: number;
  label?: string;
  showPercentage?: boolean;
  animated?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function ProgressBar({
  progress,
  tone = 'primary',
  domain,
  color,
  height = 8,
  label,
  showPercentage = false,
  animated = true,
  style,
  accessibilityLabel,
}: ProgressBarProps): React.JSX.Element {
  const { tokens, material, domainAccents, isDark } = useAppTheme();
  const clamped = Number.isFinite(progress) ? Math.max(0, Math.min(100, progress)) : 0;
  const animValue = useRef(new Animated.Value(clamped)).current;

  useEffect(() => {
    if (!animated || material.reducedEffects) {
      animValue.setValue(clamped);
      return;
    }
    Animated.timing(animValue, {
      toValue: clamped,
      duration: 280,
      useNativeDriver: false,
    }).start();
  }, [clamped, animated, material.reducedEffects, animValue]);

  const fillColor = color ?? (domain ? domainAccents[domain] : tokens[tone]);
  const trackBg = hexWithAlpha(tokens.foreground, isDark ? 0.14 : 0.11);

  const widthInterpolated = animValue.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <View
      style={[styles.container, style]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped) }}
      accessibilityLabel={accessibilityLabel ?? label}
    >
      {label || showPercentage ? (
        <View style={styles.headerRow}>
          {label ? (
            <Text style={[styles.label, { color: tokens.mutedForeground }]} numberOfLines={1}>
              {label}
            </Text>
          ) : (
            <View />
          )}
          {showPercentage ? (
            <Text style={[styles.pct, { color: tokens.foreground }]}>
              {Math.round(clamped)}%
            </Text>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.track,
          {
            height,
            borderRadius: RADII.full,
            backgroundColor: trackBg,
          },
        ]}
      >
        <Animated.View
          style={[
            styles.fill,
            {
              width: widthInterpolated,
              height,
              borderRadius: RADII.full,
              backgroundColor: fillColor,
            },
          ]}
        >
          {material.specular.enabled ? (
            <View
              pointerEvents="none"
              style={[styles.sheen, { backgroundColor: 'rgba(255,255,255,0.28)' }]}
            />
          ) : null}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: SPACING.xs + 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  pct: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  track: {
    width: '100%',
    overflow: 'hidden',
  },
  fill: {
    minWidth: 0,
    overflow: 'hidden',
    position: 'relative',
  },
  sheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
  },
});
