import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Check,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Sparkles,
  Sun,
} from 'lucide-react-native';
import {
  ACCENT_OVERRIDES,
  COLOR_THEMES,
  getSignatureThemeById,
  oklchToHex,
} from '@habitflow/ui-tokens';
import { hexWithAlpha } from '../../../theme/material-engine';
import { useAppTheme, type ThemeModePreference } from '../../../theme/ThemeProvider';
import { Card, DomainBadge, SectionHeader } from '../../ui';
import { LiveThemePreviewStrip } from './LiveThemePreviewStrip';
import { MaterialStyleSelector } from './MaterialStyleSelector';
import { SignatureThemeGallery } from './SignatureThemeGallery';

const MODE_OPTIONS: Array<{
  id: ThemeModePreference;
  label: string;
  icon: typeof Sun;
}> = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
];

export function AppearanceThemeStudioCard(): React.JSX.Element {
  const {
    tokens,
    material,
    isDark,
    mode,
    modePreference,
    themeId,
    accentId,
    reducedEffects,
    activeSignatureTheme,
    setMode,
    setThemeId,
    setAccentId,
    setReducedEffects,
    resetAppearance,
  } = useAppTheme();

  const activePresetLabel = activeSignatureTheme
    ? getSignatureThemeById(activeSignatureTheme).name
    : 'Custom Mix';

  const switchTrack = { false: tokens.muted, true: tokens.primary };

  return (
    <Card surface="hero" domain="ai" style={styles.studioCard}>
      <SectionHeader
        title="Theme Studio"
        subtitle="Multi-material surface engine, 10 OKLCH palettes & 8 curated presets"
        domain="ai"
        icon={<Palette size={18} color={tokens.primary} />}
        action={
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync().catch(() => undefined);
              void resetAppearance();
            }}
            accessibilityRole="button"
            accessibilityLabel="Reset appearance to default Liquid Glacier"
            style={[
              styles.resetBtn,
              {
                borderRadius: material.radii.chip,
                backgroundColor: material.surfaces.subtle.backgroundColor,
                borderColor: material.surfaces.subtle.borderColor,
              },
            ]}
          >
            <RotateCcw size={12} color={tokens.mutedForeground} />
            <Text style={[styles.resetText, { color: tokens.mutedForeground }]}>Reset</Text>
          </Pressable>
        }
      />

      <View style={styles.activeRow}>
        <DomainBadge
          label={`Active: ${activePresetLabel}`}
          domain="ai"
          icon={<Sparkles size={11} color={tokens.primary} />}
        />
        {modePreference === 'system' ? (
          <Text style={[styles.systemHint, { color: tokens.mutedForeground }]}>
            System → {mode === 'dark' ? 'Dark' : 'Light'}
          </Text>
        ) : null}
      </View>

      {/* Live Preview */}
      <LiveThemePreviewStrip />

      {/* 1. Surface Mode */}
      <View style={styles.block}>
        <Text style={[styles.blockLabel, { color: tokens.mutedForeground }]}>
          SURFACE MODE
        </Text>
        <View
          style={[
            styles.modeTrack,
            {
              borderRadius: material.radii.chip === 9999 ? 9999 : material.radii.input,
              backgroundColor: material.surfaces.subtle.backgroundColor,
              borderColor: material.surfaces.subtle.borderColor,
            },
          ]}
        >
          {MODE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const selected = modePreference === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => undefined);
                  void setMode(opt.id);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[
                  styles.modeBtn,
                  {
                    borderRadius:
                      material.radii.chip === 9999 ? 9999 : Math.max(6, material.radii.input - 4),
                    backgroundColor: selected ? tokens.primary : 'transparent',
                  },
                ]}
              >
                <Icon
                  size={14}
                  color={selected ? tokens.primaryForeground : tokens.mutedForeground}
                />
                <Text
                  style={[
                    styles.modeText,
                    { color: selected ? tokens.primaryForeground : tokens.foreground },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* 2. Signature Themes */}
      <View style={styles.block}>
        <Text style={[styles.blockLabel, { color: tokens.mutedForeground }]}>
          1-CLICK SIGNATURE THEMES
        </Text>
        <SignatureThemeGallery />
      </View>

      {/* 3. Material Style */}
      <View style={styles.block}>
        <Text style={[styles.blockLabel, { color: tokens.mutedForeground }]}>
          MATERIAL STYLE
        </Text>
        <MaterialStyleSelector />
      </View>

      {/* 4. 10 Color Palettes */}
      <View style={styles.block}>
        <Text style={[styles.blockLabel, { color: tokens.mutedForeground }]}>
          COLOR PALETTE ({COLOR_THEMES.length})
        </Text>
        <View style={styles.themeGrid}>
          {COLOR_THEMES.map((theme) => {
            const selected = theme.id === themeId;
            const preview = isDark ? theme.darkPreview : theme.lightPreview;
            return (
              <Pressable
                key={theme.id}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => undefined);
                  void setThemeId(theme.id);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[
                  styles.themeOption,
                  {
                    borderRadius: material.radii.subtle,
                    backgroundColor: selected
                      ? hexWithAlpha(tokens.primary, isDark ? 0.14 : 0.08)
                      : material.surfaces.subtle.backgroundColor,
                    borderColor: selected ? tokens.primary : material.surfaces.subtle.borderColor,
                    borderWidth: selected ? 2 : 1,
                  },
                ]}
              >
                <View style={styles.swatchHeader}>
                  <View style={styles.swatches}>
                    <View style={[styles.dot, { backgroundColor: oklchToHex(preview.bg) }]} />
                    <View style={[styles.dot, { backgroundColor: oklchToHex(preview.primary) }]} />
                    <View style={[styles.dot, { backgroundColor: oklchToHex(preview.secondary) }]} />
                  </View>
                  {selected ? (
                    <View style={[styles.smallCheck, { backgroundColor: tokens.primary }]}>
                      <Check size={9} color={tokens.primaryForeground} strokeWidth={3} />
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.themeName, { color: tokens.foreground }]} numberOfLines={1}>
                  {theme.name}
                </Text>
                <Text style={[styles.themeTag, { color: tokens.mutedForeground }]} numberOfLines={1}>
                  {theme.tagline}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* 5. Accent Override */}
      <View style={styles.block}>
        <Text style={[styles.blockLabel, { color: tokens.mutedForeground }]}>
          ACCENT OVERRIDE
        </Text>
        <View style={styles.accentRow}>
          {ACCENT_OVERRIDES.map((accent) => {
            const selected = accent.id === accentId;
            const swatchHex = oklchToHex(isDark ? accent.swatchDark : accent.swatchLight);
            return (
              <Pressable
                key={accent.id}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => undefined);
                  void setAccentId(accent.id);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[
                  styles.accentChip,
                  {
                    borderRadius: material.radii.chip,
                    backgroundColor: selected
                      ? hexWithAlpha(tokens.primary, isDark ? 0.2 : 0.12)
                      : material.surfaces.subtle.backgroundColor,
                    borderColor: selected ? tokens.primary : material.surfaces.subtle.borderColor,
                  },
                ]}
              >
                <View style={[styles.accentDot, { backgroundColor: swatchHex }]}>
                  {selected ? (
                    <Check size={10} color={tokens.primaryForeground} strokeWidth={3} />
                  ) : null}
                </View>
                <Text style={[styles.accentLabel, { color: tokens.foreground }]}>
                  {accent.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* 6. Glass & Motion Effects Toggle */}
      <View
        style={[
          styles.effectsRow,
          {
            borderRadius: material.radii.subtle,
            backgroundColor: material.surfaces.subtle.backgroundColor,
            borderColor: material.surfaces.subtle.borderColor,
          },
        ]}
      >
        <View style={styles.effectsText}>
          <Text style={[styles.effectsTitle, { color: tokens.foreground }]}>
            Reduced Effects &amp; Battery Mode
          </Text>
          <Text style={[styles.effectsMeta, { color: tokens.mutedForeground }]}>
            Disables ambient meshes, hero glow, specular rims &amp; press bounce
          </Text>
        </View>
        <Switch
          value={reducedEffects}
          onValueChange={(next) => {
            void Haptics.selectionAsync().catch(() => undefined);
            void setReducedEffects(next);
          }}
          trackColor={switchTrack}
          thumbColor={tokens.foreground}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  studioCard: {
    gap: 16,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
  },
  resetText: {
    fontSize: 11,
    fontWeight: '700',
  },
  activeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  systemHint: {
    fontSize: 11,
    fontWeight: '600',
  },
  block: {
    gap: 8,
  },
  blockLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  modeTrack: {
    flexDirection: 'row',
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
  },
  modeText: {
    fontSize: 13,
    fontWeight: '700',
  },
  themeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  themeOption: {
    width: '48.2%',
    padding: 10,
    gap: 4,
  },
  swatchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  swatches: {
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
  smallCheck: {
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeName: {
    fontSize: 12,
    fontWeight: '700',
  },
  themeTag: {
    fontSize: 10,
  },
  accentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  accentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
  },
  accentDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accentLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  effectsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderWidth: 1,
    padding: 12,
  },
  effectsText: {
    flex: 1,
    gap: 2,
  },
  effectsTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  effectsMeta: {
    fontSize: 11,
    lineHeight: 15,
  },
});
