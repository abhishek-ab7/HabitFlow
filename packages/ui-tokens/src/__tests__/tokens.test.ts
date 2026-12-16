import { describe, expect, it } from 'vitest';
import {
  ACCENT_OVERRIDES,
  CATEGORY_HEX,
  COLOR_THEMES,
  DEFAULT_ACCENT_OVERRIDE,
  DEFAULT_COLOR_THEME,
  DEFAULT_DESIGN_STYLE,
  DEFAULT_SIGNATURE_THEME,
  DESIGN_STYLES,
  RADII,
  SIGNATURE_THEMES,
  SPACING,
  SPRING_PRESETS,
  findMatchingSignatureTheme,
  getAccentOverrideById,
  getColorThemeById,
  getDesignStyleById,
  getSignatureThemeById,
  isValidAccentOverride,
  isValidColorTheme,
  isValidDesignStyle,
  isValidSignatureTheme,
  oklchToHex,
  resolveNativeTheme,
  resolveThemeTokens,
} from '../index';
import type { ThemeMode, ThemeTokenKey } from '../types';

const HEX_RE = /^#[0-9a-f]{6}$/;

const EXPECTED_TOKEN_KEYS: readonly ThemeTokenKey[] = [
  'background',
  'foreground',
  'card',
  'cardForeground',
  'cardElevated',
  'popover',
  'popoverForeground',
  'primary',
  'primaryForeground',
  'secondary',
  'secondaryForeground',
  'muted',
  'mutedForeground',
  'accent',
  'accentForeground',
  'destructive',
  'border',
  'input',
  'ring',
  'success',
  'successForeground',
  'warning',
  'warningForeground',
  'info',
  'infoForeground',
  'rest',
  'restForeground',
  'invest',
  'chart1',
  'chart2',
  'chart3',
  'chart4',
  'chart5',
  'categoryHealth',
  'categoryWork',
  'categoryLearning',
  'categoryPersonal',
  'categoryFinance',
  'categoryRelationships',
  'surfaceLowest',
  'surfaceLow',
  'surfaceContainer',
  'surfaceHigh',
  'surfaceHighest',
  'meshPrimary',
  'meshSecondary',
];

function hexToRgb(hex: string): [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

describe('oklchToHex', () => {
  it('converts pure neutral white and black accurately', () => {
    expect(oklchToHex('oklch(1 0 0)')).toBe('#ffffff');
    expect(oklchToHex('oklch(0 0 0)')).toBe('#000000');
    expect(oklchToHex('oklch(100% 0 0)')).toBe('#ffffff');
    expect(oklchToHex('oklch(0% 0 none)')).toBe('#000000');
  });

  it('converts HabitFlow mint, amber, and cobalt tokens to accurate sRGB hex', () => {
    const mintLight = oklchToHex('oklch(0.52 0.14 163)');
    expect(mintLight).toMatch(HEX_RE);
    const [mr, mg, mb] = hexToRgb(mintLight);
    expect(mg).toBeGreaterThan(mr + 60);
    expect(mg).toBeGreaterThan(mb);

    const amberDark = oklchToHex('oklch(0.77 0.155 76)');
    expect(amberDark).toMatch(HEX_RE);
    const [ar, ag, ab] = hexToRgb(amberDark);
    expect(ar).toBeGreaterThan(200);
    expect(ag).toBeGreaterThan(150);
    expect(ab).toBeLessThan(80);

    const cobaltLight = oklchToHex('oklch(0.54 0.185 254)');
    expect(cobaltLight).toMatch(HEX_RE);
    const [cr, cg, cb] = hexToRgb(cobaltLight);
    expect(cb).toBeGreaterThan(190);
    expect(cb).toBeGreaterThan(cr + 100);
    expect(cb).toBeGreaterThan(cg + 50);
  });

  it('clamps out-of-gamut high-chroma colors cleanly without NaN', () => {
    const clamped = oklchToHex('oklch(0.7 0.45 145)');
    expect(clamped).toMatch(HEX_RE);
  });

  it('passes through valid 6-digit hex strings and rejects invalid inputs', () => {
    expect(oklchToHex('#10B981')).toBe('#10b981');
    expect(() => oklchToHex('rgb(255, 0, 0)')).toThrow();
  });
});

describe('COLOR_THEMES, DESIGN_STYLES, SIGNATURE_THEMES, and resolveNativeTheme', () => {
  it('exposes all 10 palettes, 11 accents, 4 design styles, and 8 signature themes', () => {
    expect(COLOR_THEMES).toHaveLength(10);
    expect(ACCENT_OVERRIDES).toHaveLength(11);
    expect(DESIGN_STYLES).toHaveLength(4);
    expect(SIGNATURE_THEMES).toHaveLength(8);

    expect(isValidColorTheme(DEFAULT_COLOR_THEME)).toBe(true);
    expect(isValidAccentOverride(DEFAULT_ACCENT_OVERRIDE)).toBe(true);
    expect(isValidDesignStyle(DEFAULT_DESIGN_STYLE)).toBe(true);
    expect(isValidSignatureTheme(DEFAULT_SIGNATURE_THEME)).toBe(true);

    expect(isValidColorTheme('unknown-theme')).toBe(false);
    expect(isValidAccentOverride('neon')).toBe(false);
    expect(isValidDesignStyle('brutalist')).toBe(false);
    expect(isValidSignatureTheme('unknown-signature')).toBe(false);

    expect(getColorThemeById('nordic-amber').id).toBe('nordic-amber');
    expect(getColorThemeById('glacier-prism').id).toBe('glacier-prism');
    expect(getAccentOverrideById('cobalt').id).toBe('cobalt');
    expect(getDesignStyleById('material-expressive').id).toBe('material-expressive');
    expect(getSignatureThemeById('frosted-aurora').colorThemeId).toBe('velvet-aurora');

    expect(findMatchingSignatureTheme('liquid-glass', 'glacier-prism', 'theme')).toBe('liquid-glacier');
    expect(findMatchingSignatureTheme('liquid-glass', 'glacier-prism', 'cobalt')).toBeNull();
  });

  it('resolves all 10 palettes × 2 modes × 11 accents to valid #rrggbb hex values with zero undefined/NaN', () => {
    const modes: readonly ThemeMode[] = ['light', 'dark'];
    let combinationsChecked = 0;

    for (const theme of COLOR_THEMES) {
      for (const mode of modes) {
        for (const accent of ACCENT_OVERRIDES) {
          const nativeTokens = resolveNativeTheme(theme.id, mode, accent.id);
          expect(Object.keys(nativeTokens).sort()).toEqual([...EXPECTED_TOKEN_KEYS].sort());

          for (const key of EXPECTED_TOKEN_KEYS) {
            const hex = nativeTokens[key];
            expect(hex, `${theme.id}.${mode}.${accent.id}.${key}`).toBeDefined();
            expect(hex, `${theme.id}.${mode}.${accent.id}.${key}`).toMatch(HEX_RE);
            expect(hex.includes('NaN')).toBe(false);
          }

          combinationsChecked += 1;
        }
      }
    }

    expect(combinationsChecked).toBe(10 * 2 * 11);
  });

  it('preserves theme surfaces while overriding primary/accent/ring/chart1 (and preserves chart1 for ink)', () => {
    const baseDark = resolveThemeTokens('warm-stone-forest', 'dark', 'theme');
    const cobaltDark = resolveThemeTokens('warm-stone-forest', 'dark', 'cobalt');
    const inkDark = resolveThemeTokens('warm-stone-forest', 'dark', 'ink');

    expect(cobaltDark.background).toBe(baseDark.background);
    expect(cobaltDark.card).toBe(baseDark.card);
    expect(cobaltDark.primary).toBe('oklch(0.69 0.165 252)');
    expect(cobaltDark.ring).toBe(cobaltDark.primary);
    expect(cobaltDark.chart1).toBe(cobaltDark.primary);

    expect(inkDark.background).toBe(baseDark.background);
    expect(inkDark.primary).toBe('oklch(0.95 0.003 250)');
    expect(inkDark.ring).toBe('oklch(0.76 0.006 250)');
    expect(inkDark.chart1).toBe(baseDark.chart1);
  });

  it('exports design-token constants aligned with web', () => {
    for (const hex of Object.values(CATEGORY_HEX)) {
      expect(hex).toMatch(HEX_RE);
    }
    expect(RADII.lg).toBe(12);
    expect(SPACING.cardPadding).toBe(16);
    expect(SPRING_PRESETS.default).toEqual({ stiffness: 400, damping: 25, mass: 1 });
    expect(SPRING_PRESETS.bouncy).toEqual({ stiffness: 500, damping: 15, mass: 1 });
  });
});
