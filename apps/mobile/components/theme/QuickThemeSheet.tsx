import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Check, Monitor, Moon, SlidersHorizontal, Sun } from 'lucide-react-native';
import {
  DESIGN_STYLES,
  SIGNATURE_THEMES,
  getColorThemeById,
  getDesignStyleById,
  oklchToHex,
} from '@habitflow/ui-tokens';
import { hexWithAlpha } from '../../theme/material-engine';
import { useAppTheme, type ThemeModePreference } from '../../theme/ThemeProvider';
import { Button, ModalSheet } from '../ui';

export interface QuickThemeSheetProps {
  visible: boolean;
  onClose: () => void;
}

const MODE_OPTIONS: Array<{
  id: ThemeModePreference;
  label: string;
  icon: typeof Sun;
}> = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
];

export function QuickThemeSheet({
  visible,
  onClose,
}: QuickThemeSheetProps): React.JSX.Element {
  const router = useRouter();
  const {
    tokens,
    material,
    isDark,
    modePreference,
    designStyle,
    activeSignatureTheme,
    setMode,
    setDesignStyle,
    applySignatureTheme,
  } = useAppTheme();

  const handleModeSelect = (next: ThemeModePreference) => {
    void Haptics.selectionAsync().catch(() => undefined);
    void setMode(next);
  };

  const handleSignatureSelect = (id: (typeof SIGNATURE_THEMES)[number]['id']) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    void applySignatureTheme(id);
  };

  const handleStyleSelect = (id: (typeof DESIGN_STYLES)[number]['id']) => {
    void Haptics.selectionAsync().catch(() => undefined);
    void setDesignStyle(id);
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Quick Appearance"
      subtitle="Switch mode, 1-click signature preset, or material finish"
      maxHeightPercent="86%"
      footer={
        <Button
          label="Open Full Theme Studio"
          variant="primary"
          fullWidth
          leftIcon={<SlidersHorizontal size={15} color={tokens.primaryForeground} />}
          onPress={() => {
            onClose();
            router.push('/settings');
          }}
        />
      }
    >
      {/* Surface Mode */}
      <View style={styles.section}>
        <Text style={[styles.sectionLabel, { color: tokens.mutedForeground }]}>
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
                onPress={() => handleModeSelect(opt.id)}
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
                    styles.modeLabel,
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

      {/* Material Styles */}
      <View style={styles.section}>
        <Text style={[styles.sectionLabel, { color: tokens.mutedForeground }]}>
          MATERIAL STYLE
        </Text>
        <View style={styles.styleRow}>
          {DESIGN_STYLES.map((styleDef) => {
            const selected = designStyle === styleDef.id;
            return (
              <Pressable
                key={styleDef.id}
                onPress={() => handleStyleSelect(styleDef.id)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[
                  styles.stylePill,
                  {
                    borderRadius: material.radii.chip,
                    backgroundColor: selected
                      ? hexWithAlpha(tokens.primary, isDark ? 0.22 : 0.14)
                      : material.surfaces.subtle.backgroundColor,
                    borderColor: selected ? tokens.primary : material.surfaces.subtle.borderColor,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.stylePillText,
                    { color: selected ? tokens.primary : tokens.foreground },
                  ]}
                  numberOfLines={1}
                >
                  {styleDef.shortName}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* 8 Curated Signature Themes */}
      <View style={styles.section}>
        <Text style={[styles.sectionLabel, { color: tokens.mutedForeground }]}>
          SIGNATURE THEMES
        </Text>
        <View style={styles.sigGrid}>
          {SIGNATURE_THEMES.map((sig) => {
            const palette = getColorThemeById(sig.colorThemeId);
            const styleMeta = getDesignStyleById(sig.styleId);
            const preview = isDark ? palette.darkPreview : palette.lightPreview;
            const bgHex = oklchToHex(preview.bg);
            const cardHex = oklchToHex(preview.card);
            const primaryHex = oklchToHex(preview.primary);
            const secondaryHex = oklchToHex(preview.secondary);
            const selected = activeSignatureTheme === sig.id;

            return (
              <Pressable
                key={sig.id}
                onPress={() => handleSignatureSelect(sig.id)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[
                  styles.sigCard,
                  {
                    borderRadius: material.radii.subtle + 2,
                    backgroundColor: cardHex,
                    borderColor: selected ? tokens.primary : oklchToHex(preview.border),
                  },
                ]}
              >
                <View style={styles.sigTop}>
                  <View style={styles.swatchRow}>
                    <View style={[styles.dot, { backgroundColor: bgHex }]} />
                    <View style={[styles.dot, { backgroundColor: primaryHex }]} />
                    <View style={[styles.dot, { backgroundColor: secondaryHex }]} />
                  </View>
                  {selected ? (
                    <View style={[styles.checkCircle, { backgroundColor: tokens.primary }]}>
                      <Check size={10} color={tokens.primaryForeground} strokeWidth={3} />
                    </View>
                  ) : (
                    <Text style={[styles.styleBadge, { color: primaryHex }]}>
                      {styleMeta.shortName}
                    </Text>
                  )}
                </View>

                <Text
                  style={[
                    styles.sigName,
                    { color: isDark ? '#f8fafc' : '#0f172a' },
                  ]}
                  numberOfLines={1}
                >
                  {sig.name}
                </Text>
                <Text
                  style={[
                    styles.sigTag,
                    { color: isDark ? 'rgba(226,232,240,0.72)' : 'rgba(15,23,42,0.62)' },
                  ]}
                  numberOfLines={1}
                >
                  {sig.tagline}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  sectionLabel: {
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
  modeLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  styleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  stylePill: {
    flex: 1,
    borderWidth: 1.5,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stylePillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  sigGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  sigCard: {
    width: '48.2%',
    borderWidth: 1.5,
    padding: 11,
    gap: 4,
  },
  sigTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  swatchRow: {
    flexDirection: 'row',
    gap: 4,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(128,128,128,0.28)',
  },
  checkCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  styleBadge: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  sigName: {
    fontSize: 13,
    fontWeight: '800',
  },
  sigTag: {
    fontSize: 10,
    fontWeight: '500',
  },
});
