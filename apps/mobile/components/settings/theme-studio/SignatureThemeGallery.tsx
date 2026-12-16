import React, { useId } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Check } from 'lucide-react-native';
import {
  SIGNATURE_THEMES,
  getColorThemeById,
  getDesignStyleById,
  oklchToHex,
  type DesignStyleId,
  type SignatureThemeId,
} from '@habitflow/ui-tokens';
import { hexWithAlpha } from '../../../theme/material-engine';
import { useAppTheme } from '../../../theme/ThemeProvider';

function resolveCardRadius(styleId: DesignStyleId): number {
  switch (styleId) {
    case 'material-expressive':
      return 20;
    case 'liquid-glass':
      return 18;
    case 'frosted-aurora':
      return 16;
    case 'precision-craft':
      return 10;
  }
}

export function SignatureThemeGallery(): React.JSX.Element {
  const { tokens, isDark, activeSignatureTheme, applySignatureTheme } = useAppTheme();
  const rawId = useId();
  const safeBaseId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  const handleSelect = (id: SignatureThemeId) => {
    void Haptics.selectionAsync().catch(() => undefined);
    void applySignatureTheme(id);
  };

  return (
    <View style={styles.grid}>
      {SIGNATURE_THEMES.map((sig, idx) => {
        const palette = getColorThemeById(sig.colorThemeId);
        const styleDef = getDesignStyleById(sig.styleId);
        const preview = isDark ? palette.darkPreview : palette.lightPreview;
        const resolvedTokens = isDark ? palette.dark : palette.light;

        const bgHex = oklchToHex(preview.bg);
        const cardHex = oklchToHex(preview.card);
        const borderHex = oklchToHex(preview.border);
        const primaryHex = oklchToHex(preview.primary);
        const secondaryHex = oklchToHex(preview.secondary);
        const meshAHex = oklchToHex(resolvedTokens.meshPrimary);
        const meshBHex = oklchToHex(resolvedTokens.meshSecondary);

        const selected = activeSignatureTheme === sig.id;
        const cardRadius = resolveCardRadius(sig.styleId);
        const isGlassOrFrost =
          sig.styleId === 'liquid-glass' || sig.styleId === 'frosted-aurora';
        const gradA = `hf_sig_a_${safeBaseId}_${idx}`;
        const gradB = `hf_sig_b_${safeBaseId}_${idx}`;

        return (
          <Pressable
            key={sig.id}
            onPress={() => handleSelect(sig.id)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={`Apply ${sig.name} signature theme`}
            style={({ pressed }) => [
              styles.card,
              {
                borderRadius: cardRadius,
                backgroundColor: cardHex,
                borderColor: selected ? tokens.primary : borderHex,
                borderWidth: selected ? 2 : 1,
                opacity: pressed ? 0.9 : 1,
              },
            ]}
          >
            {isGlassOrFrost ? (
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
                  <Defs>
                    <RadialGradient id={gradA} cx="15%" cy="15%" rx="70%" ry="60%">
                      <Stop
                        offset="0%"
                        stopColor={meshAHex}
                        stopOpacity={sig.styleId === 'frosted-aurora' ? 0.34 : 0.24}
                      />
                      <Stop offset="100%" stopColor={meshAHex} stopOpacity={0} />
                    </RadialGradient>
                    <RadialGradient id={gradB} cx="90%" cy="90%" rx="65%" ry="60%">
                      <Stop
                        offset="0%"
                        stopColor={meshBHex}
                        stopOpacity={sig.styleId === 'frosted-aurora' ? 0.28 : 0.18}
                      />
                      <Stop offset="100%" stopColor={meshBHex} stopOpacity={0} />
                    </RadialGradient>
                  </Defs>
                  <Rect x="0" y="0" width="100" height="100" fill={`url(#${gradA})`} />
                  <Rect x="0" y="0" width="100" height="100" fill={`url(#${gradB})`} />
                </Svg>
              </View>
            ) : null}

            {isGlassOrFrost ? (
              <View
                pointerEvents="none"
                style={[
                  styles.topRim,
                  {
                    backgroundColor: isDark
                      ? 'rgba(255,255,255,0.22)'
                      : 'rgba(255,255,255,0.9)',
                  },
                ]}
              />
            ) : null}

            <View style={styles.topRow}>
              <View style={styles.dotsRow}>
                <View style={[styles.dot, { backgroundColor: bgHex }]} />
                <View style={[styles.dot, { backgroundColor: primaryHex }]} />
                <View style={[styles.dot, { backgroundColor: secondaryHex }]} />
              </View>

              {selected ? (
                <View style={[styles.checkBadge, { backgroundColor: tokens.primary }]}>
                  <Check size={10} color={tokens.primaryForeground} strokeWidth={3} />
                </View>
              ) : (
                <View
                  style={[
                    styles.stylePill,
                    {
                      borderRadius: sig.styleId === 'precision-craft' ? 5 : 999,
                      backgroundColor: hexWithAlpha(primaryHex, isDark ? 0.22 : 0.14),
                    },
                  ]}
                >
                  <Text style={[styles.stylePillText, { color: primaryHex }]}>
                    {styleDef.shortName}
                  </Text>
                </View>
              )}
            </View>

            <Text
              style={[
                styles.name,
                { color: isDark ? '#f8fafc' : '#0f172a' },
              ]}
              numberOfLines={1}
            >
              {sig.name}
            </Text>
            <Text
              style={[
                styles.tagline,
                { color: isDark ? 'rgba(226,232,240,0.74)' : 'rgba(15,23,42,0.62)' },
              ]}
              numberOfLines={1}
            >
              {sig.tagline}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  card: {
    width: '48.2%',
    padding: 12,
    gap: 5,
    overflow: 'hidden',
    position: 'relative',
  },
  topRim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 5,
  },
  dot: {
    width: 13,
    height: 13,
    borderRadius: 6.5,
    borderWidth: 1,
    borderColor: 'rgba(128,128,128,0.28)',
  },
  checkBadge: {
    width: 19,
    height: 19,
    borderRadius: 9.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stylePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  stylePillText: {
    fontSize: 9,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  name: {
    fontSize: 13,
    fontWeight: '800',
  },
  tagline: {
    fontSize: 10,
    fontWeight: '500',
  },
});
