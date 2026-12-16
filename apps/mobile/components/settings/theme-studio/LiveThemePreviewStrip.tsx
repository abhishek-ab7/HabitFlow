import React, { useId } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Check, Flame, Sparkles, Wallet } from 'lucide-react-native';
import { getColorThemeById, getDesignStyleById } from '@habitflow/ui-tokens';
import { hexWithAlpha } from '../../../theme/material-engine';
import { useAppTheme } from '../../../theme/ThemeProvider';
import { DomainBadge } from '../../ui';

/**
 * Interactive live mini-dashboard preview showing real-time Material Style geometry,
 * ambient canvas wash, Hero radial spotlight, Finance KPI metric tile, Habit card,
 * and floating vs docked bottom navigation bar.
 */
export function LiveThemePreviewStrip(): React.JSX.Element {
  const {
    tokens,
    material,
    domainAccents,
    isDark,
    themeId,
    designStyle,
    mode,
  } = useAppTheme();
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  const paletteDef = getColorThemeById(themeId);
  const styleDef = getDesignStyleById(designStyle);

  const heroSpec = material.surfaces.hero;
  const metricSpec = material.surfaces.metric;
  const cardSpec = material.surfaces.card;
  const chromeSpec = material.surfaces.chrome;

  const meshGradA = `hf_prev_a_${safeId}`;
  const meshGradB = `hf_prev_b_${safeId}`;
  const heroGlowGrad = `hf_prev_h_${safeId}`;

  return (
    <View
      style={[
        styles.stage,
        {
          borderRadius: material.radii.card,
          backgroundColor: tokens.background,
          borderColor: tokens.border,
        },
      ]}
    >
      {material.ambientMesh.enabled ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
            <Defs>
              <RadialGradient id={meshGradA} cx="20%" cy="15%" rx="65%" ry="55%">
                <Stop
                  offset="0%"
                  stopColor={material.ambientMesh.primaryColor}
                  stopOpacity={material.ambientMesh.primaryOpacity * 1.15}
                />
                <Stop offset="100%" stopColor={material.ambientMesh.primaryColor} stopOpacity={0} />
              </RadialGradient>
              <RadialGradient id={meshGradB} cx="85%" cy="85%" rx="65%" ry="55%">
                <Stop
                  offset="0%"
                  stopColor={material.ambientMesh.secondaryColor}
                  stopOpacity={material.ambientMesh.secondaryOpacity * 1.15}
                />
                <Stop offset="100%" stopColor={material.ambientMesh.secondaryColor} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="100" fill={`url(#${meshGradA})`} />
            <Rect x="0" y="0" width="100" height="100" fill={`url(#${meshGradB})`} />
          </Svg>
        </View>
      ) : null}

      {/* Top mini status bar */}
      <View style={styles.metaRow}>
        <View style={styles.metaLeft}>
          <Sparkles size={12} color={tokens.primary} />
          <Text style={[styles.metaTitle, { color: tokens.foreground }]} numberOfLines={1}>
            {paletteDef.name}
          </Text>
        </View>
        <View style={styles.metaBadges}>
          <DomainBadge label={styleDef.shortName} domain="ai" />
          <View
            style={[
              styles.modeBadge,
              {
                borderRadius: material.radii.chip,
                backgroundColor: material.surfaces.subtle.backgroundColor,
                borderColor: material.surfaces.subtle.borderColor,
              },
            ]}
          >
            <Text style={[styles.modeBadgeText, { color: tokens.mutedForeground }]}>
              {mode === 'dark' ? 'DARK' : 'LIGHT'}
            </Text>
          </View>
        </View>
      </View>

      {/* Mini Hero card */}
      <View
        style={[
          styles.miniHero,
          {
            backgroundColor: heroSpec.backgroundColor,
            borderColor: heroSpec.borderColor,
            borderRadius: Math.min(heroSpec.borderRadius, 22),
          },
        ]}
      >
        {material.heroGlow.enabled ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
              <Defs>
                <RadialGradient id={heroGlowGrad} cx="90%" cy="10%" rx="60%" ry="70%">
                  <Stop
                    offset="0%"
                    stopColor={domainAccents.habits}
                    stopOpacity={material.heroGlow.opacity}
                  />
                  <Stop offset="100%" stopColor={domainAccents.habits} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Rect x="0" y="0" width="100" height="100" fill={`url(#${heroGlowGrad})`} />
            </Svg>
          </View>
        ) : null}
        {material.specular.enabled ? (
          <View
            pointerEvents="none"
            style={[styles.rim, { backgroundColor: material.specular.heroRimColor }]}
          />
        ) : null}

        <View style={styles.heroTop}>
          <View style={styles.heroTitleRow}>
            <Flame size={13} color={domainAccents.habits} />
            <Text style={[styles.heroTitle, { color: tokens.foreground }]}>Daily Momentum</Text>
          </View>
          <Text style={[styles.heroPct, { color: domainAccents.habits }]}>84%</Text>
        </View>
        <View style={[styles.miniBarTrack, { backgroundColor: tokens.muted }]}>
          <View
            style={[
              styles.miniBarFill,
              { width: '84%', backgroundColor: domainAccents.habits },
            ]}
          />
        </View>
      </View>

      {/* 2-Col Metric + Habit card */}
      <View style={styles.twoCol}>
        <View
          style={[
            styles.miniTile,
            {
              backgroundColor: metricSpec.backgroundColor,
              borderColor: metricSpec.borderColor,
              borderRadius: Math.min(metricSpec.borderRadius, 16),
            },
          ]}
        >
          <View
            style={[
              styles.metricTopLine,
              { backgroundColor: hexWithAlpha(domainAccents.finance, 0.85) },
            ]}
          />
          <View style={styles.tileHead}>
            <Wallet size={12} color={domainAccents.finance} />
            <Text style={[styles.tileLabel, { color: tokens.mutedForeground }]}>Safe Spend</Text>
          </View>
          <Text style={[styles.tileVal, { color: tokens.foreground }]}>₹2,450</Text>
        </View>

        <View
          style={[
            styles.miniTile,
            {
              backgroundColor: cardSpec.backgroundColor,
              borderColor: cardSpec.borderColor,
              borderRadius: Math.min(cardSpec.borderRadius, 16),
            },
          ]}
        >
          {material.specular.enabled ? (
            <View
              pointerEvents="none"
              style={[styles.rim, { backgroundColor: material.specular.topRimColor }]}
            />
          ) : null}
          <View style={styles.habitRow}>
            <View
              style={[
                styles.habitCheck,
                {
                  borderRadius: material.radii.chip === 9999 ? 9999 : 6,
                  backgroundColor: domainAccents.habits,
                },
              ]}
            >
              <Check size={10} color={tokens.successForeground} strokeWidth={3} />
            </View>
            <View style={styles.habitTextCol}>
              <Text style={[styles.habitName, { color: tokens.foreground }]} numberOfLines={1}>
                Deep Work
              </Text>
              <Text style={[styles.habitSub, { color: domainAccents.habits }]}>12d streak</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Mini Floating vs Docked Nav Preview */}
      <View
        style={[
          material.floatingTabBar ? styles.miniDockFloating : styles.miniDockDocked,
          {
            backgroundColor: chromeSpec.backgroundColor,
            borderColor: chromeSpec.borderColor,
            borderRadius: material.floatingTabBar ? Math.min(material.radii.chrome, 20) : 10,
          },
        ]}
      >
        {['Home', 'Fitness', 'Finance', 'Habits'].map((tab, idx) => {
          const active = idx === 0;
          return (
            <View
              key={tab}
              style={[
                styles.miniTabPill,
                {
                  borderRadius: material.styleId === 'precision-craft' ? 6 : 999,
                  backgroundColor: active
                    ? hexWithAlpha(tokens.primary, isDark ? 0.24 : 0.14)
                    : 'transparent',
                },
              ]}
            >
              <Text
                style={[
                  styles.miniTabLabel,
                  { color: active ? tokens.primary : tokens.mutedForeground },
                ]}
              >
                {tab}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    borderWidth: 1,
    padding: 12,
    gap: 9,
    overflow: 'hidden',
    position: 'relative',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  metaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
  },
  metaTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  metaBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  modeBadge: {
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  modeBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  miniHero: {
    borderWidth: 1,
    padding: 10,
    gap: 7,
    overflow: 'hidden',
    position: 'relative',
  },
  rim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  heroTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  heroPct: {
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  miniBarTrack: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  miniBarFill: {
    height: 6,
    borderRadius: 999,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 8,
  },
  miniTile: {
    flex: 1,
    borderWidth: 1,
    padding: 10,
    gap: 4,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
  },
  metricTopLine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
  },
  tileHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tileLabel: {
    fontSize: 10,
    fontWeight: '600',
  },
  tileVal: {
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  habitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  habitCheck: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  habitTextCol: {
    flex: 1,
    gap: 1,
  },
  habitName: {
    fontSize: 12,
    fontWeight: '700',
  },
  habitSub: {
    fontSize: 10,
    fontWeight: '700',
  },
  miniDockFloating: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderWidth: 1,
    paddingVertical: 5,
    paddingHorizontal: 6,
    marginHorizontal: 8,
    marginTop: 2,
  },
  miniDockDocked: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 6,
    marginTop: 2,
  },
  miniTabPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  miniTabLabel: {
    fontSize: 10,
    fontWeight: '700',
  },
});
