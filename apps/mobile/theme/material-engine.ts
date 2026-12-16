import type {
  DesignStyleId,
  DomainKey,
  NativeThemeTokens,
  SurfaceRole,
} from '@habitflow/ui-tokens';

function parseHexRgb(hex: string): [number, number, number] | null {
  const normalized = hex.trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(normalized)) return null;
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);
  return [r, g, b];
}

function toHexByte(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0');
}

/**
 * Attaches an alpha channel (`0..1`) to a 6-digit `#rrggbb` color as `#rrggbbaa`.
 * Passes non-6-hex strings through safely.
 */
export function hexWithAlpha(hex: string, alpha: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  const clamped = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 1;
  return `#${toHexByte(rgb[0])}${toHexByte(rgb[1])}${toHexByte(rgb[2])}${toHexByte(clamped * 255)}`;
}

/**
 * Linearly blends two 6-digit `#rrggbb` colors in sRGB space.
 * Falls back cleanly to `hexA` on malformed inputs.
 */
export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const rgbA = parseHexRgb(hexA);
  const rgbB = parseHexRgb(hexB);
  if (!rgbA) return hexA;
  if (!rgbB) return `#${toHexByte(rgbA[0])}${toHexByte(rgbA[1])}${toHexByte(rgbA[2])}`;
  const t = Number.isFinite(weightB) ? Math.max(0, Math.min(1, weightB)) : 0;
  const r = rgbA[0] + (rgbB[0] - rgbA[0]) * t;
  const g = rgbA[1] + (rgbB[1] - rgbA[1]) * t;
  const b = rgbA[2] + (rgbB[2] - rgbA[2]) * t;
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

/**
 * Resolves the harmonized semantic hex accent for a given domain in both light & dark modes.
 */
export function resolveDomainAccent(
  domain: DomainKey,
  tokens: NativeThemeTokens,
  isDark: boolean
): string {
  switch (domain) {
    case 'habits':
      return tokens.success;
    case 'finance':
      return mixHex(tokens.primary, tokens.info, isDark ? 0.25 : 0.2);
    case 'fitness':
      return tokens.warning;
    case 'goals':
      return mixHex(tokens.primary, tokens.chart4, isDark ? 0.55 : 0.5);
    case 'tasks':
      return tokens.info;
    case 'analytics':
      return tokens.chart2;
    case 'ai':
      return tokens.primary;
  }
}

export function resolveAllDomainAccents(
  tokens: NativeThemeTokens,
  isDark: boolean
): Record<DomainKey, string> {
  return {
    habits: resolveDomainAccent('habits', tokens, isDark),
    finance: resolveDomainAccent('finance', tokens, isDark),
    fitness: resolveDomainAccent('fitness', tokens, isDark),
    goals: resolveDomainAccent('goals', tokens, isDark),
    tasks: resolveDomainAccent('tasks', tokens, isDark),
    analytics: resolveDomainAccent('analytics', tokens, isDark),
    ai: resolveDomainAccent('ai', tokens, isDark),
  };
}

export interface MaterialSurfaceSpec {
  backgroundColor: string;
  borderColor: string;
  borderWidth: number;
  borderRadius: number;
  elevation: number;
}

export interface NativeMaterialRecipe {
  styleId: DesignStyleId;
  isDark: boolean;
  reducedEffects: boolean;
  radii: {
    hero: number;
    card: number;
    metric: number;
    subtle: number;
    chrome: number;
    button: number;
    chip: number;
    input: number;
    sheet: number;
  };
  borders: {
    cardWidth: number;
    subtleWidth: number;
    heroWidth: number;
  };
  specular: {
    enabled: boolean;
    topRimColor: string;
    heroRimColor: string;
    chromeRimColor: string;
  };
  ambientMesh: {
    enabled: boolean;
    variant: 'none' | 'skylight' | 'aurora';
    primaryColor: string;
    primaryOpacity: number;
    secondaryColor: string;
    secondaryOpacity: number;
  };
  heroGlow: {
    enabled: boolean;
    opacity: number;
  };
  elevation: {
    card: number;
    hero: number;
    metric: number;
    chrome: number;
  };
  floatingTabBar: boolean;
  surfaces: Record<SurfaceRole, MaterialSurfaceSpec>;
  aiRimColors: readonly [string, string, string];
}

export function resolveMaterialRecipe(
  styleId: DesignStyleId,
  tokens: NativeThemeTokens,
  isDark: boolean,
  reducedEffects: boolean
): NativeMaterialRecipe {
  const aiRimColors: readonly [string, string, string] = [
    tokens.primary,
    tokens.info,
    tokens.meshSecondary,
  ];

  switch (styleId) {
    case 'frosted-aurora': {
      const radii = {
        hero: 22,
        card: 18,
        metric: 16,
        subtle: 12,
        chrome: 24,
        button: 14,
        chip: 12,
        input: 12,
        sheet: 26,
      };
      const borderColor = mixHex(tokens.border, tokens.meshPrimary, isDark ? 0.28 : 0.18);
      const cardBg = mixHex(tokens.card, tokens.meshPrimary, isDark ? 0.08 : 0.04);
      const heroBg = mixHex(tokens.cardElevated, tokens.meshPrimary, isDark ? 0.12 : 0.06);
      const metricBg = mixHex(tokens.card, tokens.meshSecondary, isDark ? 0.07 : 0.035);
      const subtleBg = mixHex(tokens.surfaceLow, tokens.meshPrimary, isDark ? 0.06 : 0.03);
      const chromeBg = hexWithAlpha(
        mixHex(tokens.cardElevated, tokens.meshPrimary, 0.08),
        isDark ? 0.94 : 0.95
      );
      const elevation = { card: 3, hero: 7, metric: 2, chrome: 14 };

      return {
        styleId,
        isDark,
        reducedEffects,
        radii,
        borders: { cardWidth: 1, subtleWidth: 1, heroWidth: 1 },
        specular: {
          enabled: !reducedEffects,
          topRimColor: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.88)',
          heroRimColor: isDark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.95)',
          chromeRimColor: isDark ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.94)',
        },
        ambientMesh: {
          enabled: !reducedEffects,
          variant: 'aurora',
          primaryColor: tokens.meshPrimary,
          primaryOpacity: isDark ? 0.26 : 0.16,
          secondaryColor: tokens.meshSecondary,
          secondaryOpacity: isDark ? 0.22 : 0.13,
        },
        heroGlow: { enabled: !reducedEffects, opacity: isDark ? 0.18 : 0.12 },
        elevation,
        floatingTabBar: true,
        surfaces: {
          hero: {
            backgroundColor: heroBg,
            borderColor,
            borderWidth: 1,
            borderRadius: radii.hero,
            elevation: elevation.hero,
          },
          metric: {
            backgroundColor: metricBg,
            borderColor,
            borderWidth: 1,
            borderRadius: radii.metric,
            elevation: elevation.metric,
          },
          card: {
            backgroundColor: cardBg,
            borderColor,
            borderWidth: 1,
            borderRadius: radii.card,
            elevation: elevation.card,
          },
          subtle: {
            backgroundColor: subtleBg,
            borderColor: hexWithAlpha(borderColor, 0.8),
            borderWidth: 1,
            borderRadius: radii.subtle,
            elevation: 0,
          },
          chrome: {
            backgroundColor: chromeBg,
            borderColor,
            borderWidth: 1,
            borderRadius: radii.chrome,
            elevation: elevation.chrome,
          },
        },
        aiRimColors,
      };
    }

    case 'material-expressive': {
      const radii = {
        hero: 28,
        card: 24,
        metric: 20,
        subtle: 14,
        chrome: 28,
        button: 9999,
        chip: 9999,
        input: 16,
        sheet: 30,
      };
      const borderColor = hexWithAlpha(tokens.border, isDark ? 0.55 : 0.65);
      const elevation = { card: 0, hero: 2, metric: 0, chrome: 8 };

      return {
        styleId,
        isDark,
        reducedEffects,
        radii,
        borders: { cardWidth: 1, subtleWidth: 1, heroWidth: 1 },
        specular: {
          enabled: false,
          topRimColor: 'transparent',
          heroRimColor: 'transparent',
          chromeRimColor: 'transparent',
        },
        ambientMesh: {
          enabled: false,
          variant: 'none',
          primaryColor: tokens.meshPrimary,
          primaryOpacity: 0,
          secondaryColor: tokens.meshSecondary,
          secondaryOpacity: 0,
        },
        heroGlow: { enabled: !reducedEffects, opacity: isDark ? 0.10 : 0.07 },
        elevation,
        floatingTabBar: false,
        surfaces: {
          hero: {
            backgroundColor: tokens.surfaceHigh,
            borderColor,
            borderWidth: 1,
            borderRadius: radii.hero,
            elevation: elevation.hero,
          },
          metric: {
            backgroundColor: tokens.surfaceContainer,
            borderColor,
            borderWidth: 1,
            borderRadius: radii.metric,
            elevation: elevation.metric,
          },
          card: {
            backgroundColor: tokens.surfaceContainer,
            borderColor,
            borderWidth: 1,
            borderRadius: radii.card,
            elevation: elevation.card,
          },
          subtle: {
            backgroundColor: tokens.surfaceLow,
            borderColor: hexWithAlpha(tokens.border, isDark ? 0.42 : 0.5),
            borderWidth: 1,
            borderRadius: radii.subtle,
            elevation: 0,
          },
          chrome: {
            backgroundColor: tokens.surfaceHighest,
            borderColor,
            borderWidth: 1,
            borderRadius: radii.chrome,
            elevation: elevation.chrome,
          },
        },
        aiRimColors,
      };
    }

    case 'precision-craft': {
      const radii = {
        hero: 14,
        card: 12,
        metric: 10,
        subtle: 8,
        chrome: 14,
        button: 9,
        chip: 8,
        input: 8,
        sheet: 18,
      };
      const borderColor = tokens.border;
      const elevation = { card: 0, hero: 2, metric: 0, chrome: 6 };

      return {
        styleId,
        isDark,
        reducedEffects,
        radii,
        borders: { cardWidth: 1, subtleWidth: 1, heroWidth: 1 },
        specular: {
          enabled: isDark && !reducedEffects,
          topRimColor: 'rgba(255,255,255,0.09)',
          heroRimColor: 'rgba(255,255,255,0.14)',
          chromeRimColor: 'rgba(255,255,255,0.10)',
        },
        ambientMesh: {
          enabled: false,
          variant: 'none',
          primaryColor: tokens.meshPrimary,
          primaryOpacity: 0,
          secondaryColor: tokens.meshSecondary,
          secondaryOpacity: 0,
        },
        heroGlow: { enabled: !reducedEffects, opacity: isDark ? 0.09 : 0.05 },
        elevation,
        floatingTabBar: false,
        surfaces: {
          hero: {
            backgroundColor: tokens.cardElevated,
            borderColor,
            borderWidth: 1,
            borderRadius: radii.hero,
            elevation: elevation.hero,
          },
          metric: {
            backgroundColor: tokens.card,
            borderColor,
            borderWidth: 1,
            borderRadius: radii.metric,
            elevation: elevation.metric,
          },
          card: {
            backgroundColor: tokens.card,
            borderColor,
            borderWidth: 1,
            borderRadius: radii.card,
            elevation: elevation.card,
          },
          subtle: {
            backgroundColor: tokens.surfaceLow,
            borderColor,
            borderWidth: 1,
            borderRadius: radii.subtle,
            elevation: 0,
          },
          chrome: {
            backgroundColor: tokens.cardElevated,
            borderColor,
            borderWidth: 1,
            borderRadius: radii.chrome,
            elevation: elevation.chrome,
          },
        },
        aiRimColors,
      };
    }

    case 'liquid-glass':
    default: {
      const radii = {
        hero: 24,
        card: 20,
        metric: 18,
        subtle: 13,
        chrome: 26,
        button: 9999,
        chip: 9999,
        input: 14,
        sheet: 28,
      };
      const borderColor = isDark
        ? 'rgba(255,255,255,0.14)'
        : hexWithAlpha(tokens.border, 0.85);
      const cardBg = isDark
        ? mixHex(tokens.card, tokens.surfaceHigh, 0.18)
        : mixHex(tokens.card, tokens.background, 0.08);
      const heroBg = isDark
        ? mixHex(tokens.cardElevated, tokens.surfaceHighest, 0.2)
        : mixHex(tokens.cardElevated, '#ffffff', 0.18);
      const metricBg = isDark
        ? mixHex(tokens.card, tokens.surfaceContainer, 0.2)
        : mixHex(tokens.card, tokens.background, 0.05);
      const chromeBg = hexWithAlpha(tokens.cardElevated, isDark ? 0.94 : 0.95);
      const elevation = { card: 2, hero: 6, metric: 2, chrome: 14 };

      return {
        styleId: 'liquid-glass',
        isDark,
        reducedEffects,
        radii,
        borders: { cardWidth: 1, subtleWidth: 1, heroWidth: 1 },
        specular: {
          enabled: !reducedEffects,
          topRimColor: isDark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.92)',
          heroRimColor: isDark ? 'rgba(255,255,255,0.26)' : '#ffffff',
          chromeRimColor: isDark ? 'rgba(255,255,255,0.22)' : '#ffffff',
        },
        ambientMesh: {
          enabled: !reducedEffects,
          variant: 'skylight',
          primaryColor: tokens.meshPrimary,
          primaryOpacity: isDark ? 0.2 : 0.14,
          secondaryColor: tokens.meshSecondary,
          secondaryOpacity: isDark ? 0.12 : 0.08,
        },
        heroGlow: { enabled: !reducedEffects, opacity: isDark ? 0.16 : 0.11 },
        elevation,
        floatingTabBar: true,
        surfaces: {
          hero: {
            backgroundColor: heroBg,
            borderColor,
            borderWidth: 1,
            borderRadius: radii.hero,
            elevation: elevation.hero,
          },
          metric: {
            backgroundColor: metricBg,
            borderColor,
            borderWidth: 1,
            borderRadius: radii.metric,
            elevation: elevation.metric,
          },
          card: {
            backgroundColor: cardBg,
            borderColor,
            borderWidth: 1,
            borderRadius: radii.card,
            elevation: elevation.card,
          },
          subtle: {
            backgroundColor: tokens.surfaceLow,
            borderColor: isDark
              ? 'rgba(255,255,255,0.09)'
              : hexWithAlpha(tokens.border, 0.72),
            borderWidth: 1,
            borderRadius: radii.subtle,
            elevation: 0,
          },
          chrome: {
            backgroundColor: chromeBg,
            borderColor,
            borderWidth: 1,
            borderRadius: radii.chrome,
            elevation: elevation.chrome,
          },
        },
        aiRimColors,
      };
    }
  }
}

export function resolveSurfaceStyle(
  role: SurfaceRole,
  recipe: NativeMaterialRecipe,
  tokens: NativeThemeTokens,
  domainColor?: string
): MaterialSurfaceSpec {
  const base = recipe.surfaces[role];
  if (!domainColor || (role !== 'hero' && role !== 'chrome')) {
    return base;
  }

  const borderSeed = base.borderColor.startsWith('#') ? base.borderColor.slice(0, 7) : tokens.border;
  return {
    ...base,
    borderColor: mixHex(borderSeed, domainColor, recipe.isDark ? 0.26 : 0.18),
  };
}
