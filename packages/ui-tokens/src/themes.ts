import { oklchToHex } from './oklch';
import { ACCENT_PATCHES, THEME_PALETTES } from './theme-palettes';
import type {
  AccentOverrideDefinition,
  AccentOverrideId,
  ColorThemeDefinition,
  ColorThemeId,
  DesignStyleDefinition,
  DesignStyleId,
  NativeThemeTokens,
  SignatureThemeDefinition,
  SignatureThemeId,
  ThemeMode,
  ThemeTokenKey,
  ThemeTokenMap,
} from './types';

export { CATEGORY_HEX, RADII, SPACING, SPRING_PRESETS } from './design-tokens';

export const DEFAULT_COLOR_THEME: ColorThemeId = 'glacier-prism';
export const DEFAULT_DESIGN_STYLE: DesignStyleId = 'liquid-glass';
export const DEFAULT_SIGNATURE_THEME: SignatureThemeId = 'liquid-glacier';
export const DEFAULT_ACCENT_OVERRIDE: AccentOverrideId = 'theme';

export const COLOR_THEME_STORAGE_KEY = 'habitflow_color_theme';
export const DESIGN_STYLE_STORAGE_KEY = 'habitflow_design_style';
export const ACCENT_OVERRIDE_STORAGE_KEY = 'habitflow_accent_override';
export const REDUCED_EFFECTS_STORAGE_KEY = 'habitflow_reduced_effects';
export const LEGACY_ACCENT_STORAGE_KEY = 'habitflow_accent';

export const DESIGN_STYLES: readonly DesignStyleDefinition[] = [
  {
    id: 'liquid-glass',
    name: 'Liquid Glass',
    shortName: 'Liquid',
    tagline: 'Apple HIG-inspired concentric glass & specular rims',
    description: 'Detached translucent chrome, specular edge highlights, and luminous satin cards.',
    badge: 'Flagship',
  },
  {
    id: 'frosted-aurora',
    name: 'Frosted Aurora',
    shortName: 'Frosted',
    tagline: 'Spatial frosted panes over an ambient color mesh',
    description: 'Layered satin frost over a soft dual-pool aurora canvas with luminous prism strokes.',
    badge: 'Spatial',
  },
  {
    id: 'material-expressive',
    name: 'Material 3 Expressive',
    shortName: 'Material',
    tagline: 'Zero-blur 5-step tonal elevation & expressive pills',
    description: 'Tactile tonal container hierarchy, bold outer curves, capsule chips, and crisp spring feel.',
    badge: 'Tactile',
  },
  {
    id: 'precision-craft',
    name: 'Precision Craft',
    shortName: 'Craft',
    tagline: 'Architectural studio bento with 1px hairlines',
    description: 'High-discipline solid luminance steps, razor hairlines, and localized hero spotlights.',
    badge: 'Studio',
  },
];

export const COLOR_THEMES: readonly ColorThemeDefinition[] = [
  {
    id: 'glacier-prism',
    name: 'Glacier Prism',
    tagline: 'Crystal ice · Midnight Sapphire & Azure',
    lightPreview: {
      bg: 'oklch(0.98 0.008 232)',
      card: 'oklch(0.998 0.003 232)',
      border: 'oklch(0.895 0.015 234)',
      primary: 'oklch(0.54 0.165 245)',
      secondary: 'oklch(0.56 0.145 198)',
    },
    darkPreview: {
      bg: 'oklch(0.125 0.018 248)',
      card: 'oklch(0.165 0.022 246)',
      border: 'oklch(0.268 0.024 244)',
      primary: 'oklch(0.75 0.15 232)',
      secondary: 'oklch(0.74 0.135 198)',
    },
    themeColorLight: '#f4f8fc',
    themeColorDark: '#0a101b',
    ...THEME_PALETTES['glacier-prism'],
  },
  {
    id: 'obsidian-mint',
    name: 'Obsidian & Mint',
    tagline: 'Fintech calm · Graphite & Mint',
    lightPreview: {
      bg: 'oklch(0.985 0.002 240)',
      card: 'oklch(1 0 0)',
      border: 'oklch(0.905 0.005 240)',
      primary: 'oklch(0.52 0.14 163)',
      secondary: 'oklch(0.58 0.16 248)',
    },
    darkPreview: {
      bg: 'oklch(0.125 0.005 240)',
      card: 'oklch(0.162 0.006 240)',
      border: 'oklch(0.255 0.008 240)',
      primary: 'oklch(0.73 0.145 163)',
      secondary: 'oklch(0.69 0.15 248)',
    },
    themeColorLight: '#f8fafb',
    themeColorDark: '#0b0d0e',
    ...THEME_PALETTES['obsidian-mint'],
  },
  {
    id: 'velvet-aurora',
    name: 'Velvet Aurora',
    tagline: 'Cosmic indigo · Lavender & Electric Violet',
    lightPreview: {
      bg: 'oklch(0.98 0.010 288)',
      card: 'oklch(0.997 0.004 288)',
      border: 'oklch(0.895 0.016 286)',
      primary: 'oklch(0.52 0.19 282)',
      secondary: 'oklch(0.55 0.145 202)',
    },
    darkPreview: {
      bg: 'oklch(0.125 0.022 276)',
      card: 'oklch(0.165 0.026 278)',
      border: 'oklch(0.268 0.028 278)',
      primary: 'oklch(0.74 0.175 286)',
      secondary: 'oklch(0.74 0.135 202)',
    },
    themeColorLight: '#f8f6fc',
    themeColorDark: '#0d0c1a',
    ...THEME_PALETTES['velvet-aurora'],
  },
  {
    id: 'botanical-sage',
    name: 'Botanical Sage',
    tagline: 'Organic calm · Eucalyptus & Sage',
    lightPreview: {
      bg: 'oklch(0.976 0.012 142)',
      card: 'oklch(0.996 0.006 140)',
      border: 'oklch(0.888 0.018 140)',
      primary: 'oklch(0.47 0.12 148)',
      secondary: 'oklch(0.62 0.145 55)',
    },
    darkPreview: {
      bg: 'oklch(0.138 0.016 150)',
      card: 'oklch(0.176 0.018 150)',
      border: 'oklch(0.275 0.020 148)',
      primary: 'oklch(0.74 0.13 148)',
      secondary: 'oklch(0.76 0.135 65)',
    },
    themeColorLight: '#f3f8f3',
    themeColorDark: '#0c140e',
    ...THEME_PALETTES['botanical-sage'],
  },
  {
    id: 'rose-quartz',
    name: 'Rose Quartz',
    tagline: 'Silk blush · Velvet Plum & Champagne',
    lightPreview: {
      bg: 'oklch(0.98 0.011 18)',
      card: 'oklch(0.997 0.005 18)',
      border: 'oklch(0.892 0.016 18)',
      primary: 'oklch(0.55 0.155 8)',
      secondary: 'oklch(0.64 0.13 55)',
    },
    darkPreview: {
      bg: 'oklch(0.135 0.018 352)',
      card: 'oklch(0.174 0.021 354)',
      border: 'oklch(0.275 0.022 354)',
      primary: 'oklch(0.74 0.145 12)',
      secondary: 'oklch(0.76 0.125 58)',
    },
    themeColorLight: '#fcf5f5',
    themeColorDark: '#160d12',
    ...THEME_PALETTES['rose-quartz'],
  },
  {
    id: 'warm-stone-forest',
    name: 'Warm Stone & Forest',
    tagline: 'Editorial paper · Espresso & Pine',
    lightPreview: {
      bg: 'oklch(0.978 0.009 80)',
      card: 'oklch(0.996 0.005 80)',
      border: 'oklch(0.892 0.014 78)',
      primary: 'oklch(0.45 0.115 152)',
      secondary: 'oklch(0.60 0.135 42)',
    },
    darkPreview: {
      bg: 'oklch(0.14 0.010 65)',
      card: 'oklch(0.178 0.011 65)',
      border: 'oklch(0.275 0.014 68)',
      primary: 'oklch(0.68 0.125 152)',
      secondary: 'oklch(0.70 0.135 42)',
    },
    themeColorLight: '#f8f6f2',
    themeColorDark: '#12100d',
    ...THEME_PALETTES['warm-stone-forest'],
  },
  {
    id: 'monochrome-cobalt',
    name: 'Monochrome Ink + Cobalt',
    tagline: 'Pitch zinc · Ink & Electric Blue',
    lightPreview: {
      bg: 'oklch(0.992 0 0)',
      card: 'oklch(1 0 0)',
      border: 'oklch(0.90 0.004 250)',
      primary: 'oklch(0.16 0.006 250)',
      secondary: 'oklch(0.54 0.19 254)',
    },
    darkPreview: {
      bg: 'oklch(0.105 0.002 250)',
      card: 'oklch(0.145 0.003 250)',
      border: 'oklch(0.245 0.005 250)',
      primary: 'oklch(0.95 0.002 250)',
      secondary: 'oklch(0.68 0.175 252)',
    },
    themeColorLight: '#fcfcfc',
    themeColorDark: '#09090b',
    ...THEME_PALETTES['monochrome-cobalt'],
  },
  {
    id: 'nordic-amber',
    name: 'Nordic Slate & Amber',
    tagline: 'Cool mist · Slate & Burnished Gold',
    lightPreview: {
      bg: 'oklch(0.976 0.006 238)',
      card: 'oklch(0.998 0.002 238)',
      border: 'oklch(0.892 0.011 238)',
      primary: 'oklch(0.58 0.155 68)',
      secondary: 'oklch(0.55 0.13 235)',
    },
    darkPreview: {
      bg: 'oklch(0.142 0.014 242)',
      card: 'oklch(0.182 0.016 242)',
      border: 'oklch(0.28 0.018 242)',
      primary: 'oklch(0.77 0.155 76)',
      secondary: 'oklch(0.70 0.135 235)',
    },
    themeColorLight: '#f4f7fa',
    themeColorDark: '#0d121a',
    ...THEME_PALETTES['nordic-amber'],
  },
  {
    id: 'sandstone-terracotta',
    name: 'Sandstone & Terracotta',
    tagline: 'Soft linen · Umber & Clay',
    lightPreview: {
      bg: 'oklch(0.974 0.011 65)',
      card: 'oklch(0.995 0.006 68)',
      border: 'oklch(0.888 0.017 62)',
      primary: 'oklch(0.55 0.145 38)',
      secondary: 'oklch(0.53 0.125 155)',
    },
    darkPreview: {
      bg: 'oklch(0.145 0.012 48)',
      card: 'oklch(0.185 0.014 48)',
      border: 'oklch(0.285 0.016 50)',
      primary: 'oklch(0.71 0.145 40)',
      secondary: 'oklch(0.70 0.135 156)',
    },
    themeColorLight: '#f8f4ee',
    themeColorDark: '#14100c',
    ...THEME_PALETTES['sandstone-terracotta'],
  },
  {
    id: 'deep-sea-cyan',
    name: 'Deep Sea & Cyan',
    tagline: 'Ice white · Abyssal Navy & Cyan',
    lightPreview: {
      bg: 'oklch(0.982 0.006 218)',
      card: 'oklch(1 0 0)',
      border: 'oklch(0.896 0.012 220)',
      primary: 'oklch(0.53 0.135 206)',
      secondary: 'oklch(0.56 0.15 162)',
    },
    darkPreview: {
      bg: 'oklch(0.13 0.018 236)',
      card: 'oklch(0.168 0.022 236)',
      border: 'oklch(0.268 0.024 234)',
      primary: 'oklch(0.75 0.13 204)',
      secondary: 'oklch(0.72 0.145 162)',
    },
    themeColorLight: '#f6fafc',
    themeColorDark: '#091119',
    ...THEME_PALETTES['deep-sea-cyan'],
  },
];

export const SIGNATURE_THEMES: readonly SignatureThemeDefinition[] = [
  {
    id: 'liquid-glacier',
    name: 'Liquid Glacier',
    tagline: 'Specular glass · Sapphire & Azure',
    styleId: 'liquid-glass',
    colorThemeId: 'glacier-prism',
    accentId: 'theme',
  },
  {
    id: 'liquid-obsidian',
    name: 'Liquid Obsidian',
    tagline: 'Specular glass · Graphite & Mint',
    styleId: 'liquid-glass',
    colorThemeId: 'obsidian-mint',
    accentId: 'theme',
  },
  {
    id: 'frosted-aurora',
    name: 'Frosted Aurora',
    tagline: 'Spatial frost · Indigo & Violet',
    styleId: 'frosted-aurora',
    colorThemeId: 'velvet-aurora',
    accentId: 'theme',
  },
  {
    id: 'frosted-deep-sea',
    name: 'Frosted Deep Sea',
    tagline: 'Spatial frost · Abyssal & Cyan',
    styleId: 'frosted-aurora',
    colorThemeId: 'deep-sea-cyan',
    accentId: 'theme',
  },
  {
    id: 'material-sage',
    name: 'Material Sage',
    tagline: 'M3 Expressive · Organic Sage',
    styleId: 'material-expressive',
    colorThemeId: 'botanical-sage',
    accentId: 'theme',
  },
  {
    id: 'material-terracotta',
    name: 'Material Terracotta',
    tagline: 'M3 Expressive · Linen & Clay',
    styleId: 'material-expressive',
    colorThemeId: 'sandstone-terracotta',
    accentId: 'theme',
  },
  {
    id: 'precision-craft',
    name: 'Precision Craft',
    tagline: 'Studio bento · Ink & Cobalt',
    styleId: 'precision-craft',
    colorThemeId: 'monochrome-cobalt',
    accentId: 'theme',
  },
  {
    id: 'velvet-quartz',
    name: 'Velvet Quartz',
    tagline: 'Spatial frost · Blush & Champagne',
    styleId: 'frosted-aurora',
    colorThemeId: 'rose-quartz',
    accentId: 'theme',
  },
];

export const ACCENT_OVERRIDES: readonly AccentOverrideDefinition[] = [
  {
    id: 'theme',
    label: 'Match Theme',
    swatchLight: 'oklch(0.54 0.165 245)',
    swatchDark: 'oklch(0.75 0.15 232)',
    ...ACCENT_PATCHES.theme,
  },
  {
    id: 'glacier',
    label: 'Glacier',
    swatchLight: 'oklch(0.54 0.165 245)',
    swatchDark: 'oklch(0.75 0.15 232)',
    ...ACCENT_PATCHES.glacier,
  },
  {
    id: 'mint',
    label: 'Mint',
    swatchLight: 'oklch(0.52 0.14 163)',
    swatchDark: 'oklch(0.73 0.145 163)',
    ...ACCENT_PATCHES.mint,
  },
  {
    id: 'violet',
    label: 'Violet',
    swatchLight: 'oklch(0.52 0.19 282)',
    swatchDark: 'oklch(0.74 0.175 286)',
    ...ACCENT_PATCHES.violet,
  },
  {
    id: 'rose',
    label: 'Rose',
    swatchLight: 'oklch(0.55 0.155 8)',
    swatchDark: 'oklch(0.74 0.145 12)',
    ...ACCENT_PATCHES.rose,
  },
  {
    id: 'forest',
    label: 'Forest',
    swatchLight: 'oklch(0.45 0.115 152)',
    swatchDark: 'oklch(0.68 0.125 152)',
    ...ACCENT_PATCHES.forest,
  },
  {
    id: 'cobalt',
    label: 'Cobalt',
    swatchLight: 'oklch(0.54 0.185 254)',
    swatchDark: 'oklch(0.69 0.165 252)',
    ...ACCENT_PATCHES.cobalt,
  },
  {
    id: 'amber',
    label: 'Amber',
    swatchLight: 'oklch(0.58 0.155 68)',
    swatchDark: 'oklch(0.77 0.155 76)',
    ...ACCENT_PATCHES.amber,
  },
  {
    id: 'terracotta',
    label: 'Terracotta',
    swatchLight: 'oklch(0.55 0.145 38)',
    swatchDark: 'oklch(0.71 0.145 40)',
    ...ACCENT_PATCHES.terracotta,
  },
  {
    id: 'cyan',
    label: 'Cyan',
    swatchLight: 'oklch(0.53 0.135 206)',
    swatchDark: 'oklch(0.75 0.13 204)',
    ...ACCENT_PATCHES.cyan,
  },
  {
    id: 'ink',
    label: 'Ink',
    swatchLight: 'oklch(0.16 0.006 250)',
    swatchDark: 'oklch(0.95 0.003 250)',
    ...ACCENT_PATCHES.ink,
  },
];

const VALID_COLOR_THEME_SET = new Set<string>(COLOR_THEMES.map((t) => t.id));
const VALID_ACCENT_OVERRIDE_SET = new Set<string>(ACCENT_OVERRIDES.map((a) => a.id));
const VALID_DESIGN_STYLE_SET = new Set<string>(DESIGN_STYLES.map((s) => s.id));
const VALID_SIGNATURE_THEME_SET = new Set<string>(SIGNATURE_THEMES.map((s) => s.id));

export function isValidColorTheme(val: unknown): val is ColorThemeId {
  return typeof val === 'string' && VALID_COLOR_THEME_SET.has(val);
}

export function isValidAccentOverride(val: unknown): val is AccentOverrideId {
  return typeof val === 'string' && VALID_ACCENT_OVERRIDE_SET.has(val);
}

export function isValidDesignStyle(val: unknown): val is DesignStyleId {
  return typeof val === 'string' && VALID_DESIGN_STYLE_SET.has(val);
}

export function isValidSignatureTheme(val: unknown): val is SignatureThemeId {
  return typeof val === 'string' && VALID_SIGNATURE_THEME_SET.has(val);
}

export function getColorThemeById(id: ColorThemeId): ColorThemeDefinition {
  return COLOR_THEMES.find((t) => t.id === id) ?? COLOR_THEMES[0];
}

export function getAccentOverrideById(id: AccentOverrideId): AccentOverrideDefinition {
  return ACCENT_OVERRIDES.find((a) => a.id === id) ?? ACCENT_OVERRIDES[0];
}

export function getDesignStyleById(id: DesignStyleId): DesignStyleDefinition {
  return DESIGN_STYLES.find((s) => s.id === id) ?? DESIGN_STYLES[0];
}

export function getSignatureThemeById(id: SignatureThemeId): SignatureThemeDefinition {
  return SIGNATURE_THEMES.find((s) => s.id === id) ?? SIGNATURE_THEMES[0];
}

export function findMatchingSignatureTheme(
  styleId: DesignStyleId,
  colorThemeId: ColorThemeId,
  accentId: AccentOverrideId = DEFAULT_ACCENT_OVERRIDE
): SignatureThemeId | null {
  const match = SIGNATURE_THEMES.find(
    (s) => s.styleId === styleId && s.colorThemeId === colorThemeId && s.accentId === accentId
  );
  return match?.id ?? null;
}

/**
 * Resolves the canonical OKLCH token map for a given theme, mode, and optional accent override.
 */
export function resolveThemeTokens(
  themeId: ColorThemeId = DEFAULT_COLOR_THEME,
  mode: ThemeMode = 'dark',
  accentId: AccentOverrideId = DEFAULT_ACCENT_OVERRIDE
): ThemeTokenMap {
  const theme = getColorThemeById(themeId);
  const accent = getAccentOverrideById(accentId);
  return {
    ...theme[mode],
    ...accent[mode],
  };
}

/**
 * Resolves a flat record of sRGB `#rrggbb` hex values ready for NativeWind `vars()`,
 * Android StatusBar/NavigationBar, and Victory Skia charts.
 */
export function resolveNativeTheme(
  themeId: ColorThemeId = DEFAULT_COLOR_THEME,
  mode: ThemeMode = 'dark',
  accentId: AccentOverrideId = DEFAULT_ACCENT_OVERRIDE
): NativeThemeTokens {
  const oklchTokens = resolveThemeTokens(themeId, mode, accentId);
  const resolved = {} as NativeThemeTokens;
  for (const key of Object.keys(oklchTokens) as ThemeTokenKey[]) {
    resolved[key] = oklchToHex(oklchTokens[key]);
  }
  return resolved;
}
