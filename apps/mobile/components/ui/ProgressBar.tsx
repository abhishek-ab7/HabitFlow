import React, { useEffect, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { RADII, SPACING } from '@habitflow/ui-tokens';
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
  color,
  height = 8,
  label,
  showPercentage = false,
  animated = true,
  style,
  accessibilityLabel,
}: ProgressBarProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const clamped = Number.isFinite(progress) ? Math.max(0, Math.min(100, progress)) : 0;
  const animValue = useRef(new Animated.Value(clamped)).current;

  useEffect(() => {
    if (!animated) {
      animValue.setValue(clamped);
      return;
    }
    Animated.timing(animValue, {
      toValue: clamped,
      duration: 280,
      useNativeDriver: false,
    }).start();
  }, [clamped, animated, animValue]);

  const fillColor = color ?? tokens[tone];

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
            backgroundColor: tokens.muted,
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
        />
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
  },
  track: {
    width: '100%',
    overflow: 'hidden',
  },
  fill: {
    minWidth: 0,
  },
});
