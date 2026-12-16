import React, { useId } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, {
  Defs,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import {
  SPACING,
  type DomainKey,
  type SurfaceRole,
} from '@habitflow/ui-tokens';
import { hexWithAlpha, resolveSurfaceStyle } from '../../theme/material-engine';
import { useAppTheme } from '../../theme/ThemeProvider';
import { DomainPlinth } from './DomainPrimitives';

export interface CardProps {
  children: React.ReactNode;
  elevated?: boolean;
  surface?: SurfaceRole;
  domain?: DomainKey;
  padded?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function Card({
  children,
  elevated = false,
  surface,
  domain,
  padded = true,
  onPress,
  style,
  accessibilityLabel,
}: CardProps): React.JSX.Element {
  const { tokens, material, domainAccents, isDark } = useAppTheme();
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  const resolvedSurface: SurfaceRole = surface ?? (elevated ? 'hero' : 'card');
  const domainColor = domain ? domainAccents[domain] : undefined;
  const spec = resolveSurfaceStyle(resolvedSurface, material, tokens, domainColor);

  const showHeroGlow = resolvedSurface === 'hero' && material.heroGlow.enabled;
  const showMetricAccent = resolvedSurface === 'metric';
  const showAiRim = domain === 'ai' && !material.reducedEffects;
  const showSpecularRim =
    material.specular.enabled &&
    resolvedSurface !== 'subtle' &&
    resolvedSurface !== 'metric' &&
    !showAiRim;

  const topRimColor =
    resolvedSurface === 'hero'
      ? material.specular.heroRimColor
      : resolvedSurface === 'chrome'
        ? material.specular.chromeRimColor
        : material.specular.topRimColor;

  const heroGlowColor = domainColor ?? tokens.primary;
  const heroGradId = `hf_hero_${safeId}`;
  const aiGradId = `hf_ai_${safeId}`;

  const cardStyle: StyleProp<ViewStyle> = [
    styles.card,
    padded ? styles.padded : undefined,
    {
      backgroundColor: spec.backgroundColor,
      borderColor: spec.borderColor,
      borderWidth: spec.borderWidth,
      borderRadius: spec.borderRadius,
      elevation: spec.elevation,
    },
    style,
  ];

  const overlays = (
    <>
      {showHeroGlow ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
            <Defs>
              <RadialGradient id={heroGradId} cx="92%" cy="8%" rx="65%" ry="60%">
                <Stop offset="0%" stopColor={heroGlowColor} stopOpacity={material.heroGlow.opacity} />
                <Stop
                  offset="60%"
                  stopColor={heroGlowColor}
                  stopOpacity={material.heroGlow.opacity * 0.25}
                />
                <Stop offset="100%" stopColor={heroGlowColor} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="100" fill={`url(#${heroGradId})`} />
          </Svg>
        </View>
      ) : null}

      {showMetricAccent ? (
        <View
          pointerEvents="none"
          style={[
            styles.metricAccentBar,
            {
              backgroundColor: hexWithAlpha(
                domainColor ?? tokens.primary,
                isDark ? 0.82 : 0.72
              ),
            },
          ]}
        />
      ) : null}

      {showAiRim ? (
        <View pointerEvents="none" style={styles.aiRimWrap}>
          <Svg width="100%" height="2" viewBox="0 0 100 2" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id={aiGradId} x1="0%" y1="0%" x2="100%" y2="0%">
                <Stop offset="0%" stopColor={material.aiRimColors[0]} stopOpacity={0.9} />
                <Stop offset="50%" stopColor={material.aiRimColors[1]} stopOpacity={0.9} />
                <Stop offset="100%" stopColor={material.aiRimColors[2]} stopOpacity={0.85} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="2" fill={`url(#${aiGradId})`} />
          </Svg>
        </View>
      ) : null}

      {showSpecularRim ? (
        <View
          pointerEvents="none"
          style={[styles.specularRim, { backgroundColor: topRimColor }]}
        />
      ) : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        android_ripple={{ color: hexWithAlpha(domainColor ?? tokens.accent, 0.35) }}
        style={({ pressed }) => [
          cardStyle,
          pressed
            ? material.reducedEffects
              ? styles.pressedReduced
              : styles.pressedTactile
            : undefined,
        ]}
      >
        {overlays}
        {children}
      </Pressable>
    );
  }

  return (
    <View style={cardStyle} accessibilityLabel={accessibilityLabel}>
      {overlays}
      {children}
    </View>
  );
}

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  domain?: DomainKey;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function SectionHeader({
  title,
  subtitle,
  action,
  domain,
  icon,
  style,
}: SectionHeaderProps): React.JSX.Element {
  const { tokens } = useAppTheme();

  return (
    <View style={[styles.sectionHeader, style]}>
      {icon ? (
        <DomainPlinth domain={domain} size="md">
          {icon}
        </DomainPlinth>
      ) : null}
      <View style={styles.sectionTitleWrap}>
        <Text style={[styles.sectionTitle, { color: tokens.foreground }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={[styles.sectionSubtitle, { color: tokens.mutedForeground }]}
            numberOfLines={2}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {action ? <View style={styles.sectionAction}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    position: 'relative',
  },
  padded: {
    padding: SPACING.cardPadding,
  },
  pressedTactile: {
    opacity: 0.94,
    transform: [{ scale: 0.985 }],
  },
  pressedReduced: {
    opacity: 0.9,
  },
  specularRim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    zIndex: 2,
  },
  metricAccentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    zIndex: 2,
  },
  aiRimWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    zIndex: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  sectionTitleWrap: {
    flex: 1,
    gap: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  sectionSubtitle: {
    fontSize: 12,
    lineHeight: 16,
  },
  sectionAction: {
    flexShrink: 0,
  },
});
