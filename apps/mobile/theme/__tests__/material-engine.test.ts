import { describe, expect, it } from 'vitest';
import {
  COLOR_THEMES,
  DESIGN_STYLES,
  resolveNativeTheme,
  type DomainKey,
  type SurfaceRole,
} from '@habitflow/ui-tokens';
import {
  hexWithAlpha,
  mixHex,
  resolveAllDomainAccents,
  resolveDomainAccent,
  resolveMaterialRecipe,
  resolveSurfaceStyle,
} from '../material-engine';

const HEX_6_REGEX = /^#[0-9a-f]{6}$/i;
const HEX_8_REGEX = /^#[0-9a-f]{8}$/i;

const ALL_DOMAINS: readonly DomainKey[] = [
  'habits',
  'finance',
  'fitness',
  'goals',
  'tasks',
  'analytics',
  'ai',
];

const ALL_SURFACES: readonly SurfaceRole[] = ['hero', 'metric', 'card', 'subtle', 'chrome'];

describe('mobile material-engine', () => {
  it('converts 6-digit hex with alpha cleanly and passes malformed values through', () => {
    expect(hexWithAlpha('#0ea5e9', 0.5)).toBe('#0ea5e980');
    expect(hexWithAlpha('#ffffff', 0)).toBe('#ffffff00');
    expect(hexWithAlpha('#000000', 1)).toBe('#000000ff');
    expect(hexWithAlpha('rgba(1,2,3,0.4)', 0.5)).toBe('rgba(1,2,3,0.4)');
  });

  it('mixes hex colors deterministically in sRGB', () => {
    expect(mixHex('#000000', '#ffffff', 0)).toBe('#000000');
    expect(mixHex('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
  });

  it('resolves distinct geometry, surfaces, and ambient behavior for all 4 Material Styles', () => {
    const tokens = resolveNativeTheme('glacier-prism', 'dark', 'theme');

    const liquid = resolveMaterialRecipe('liquid-glass', tokens, true, false);
    const frosted = resolveMaterialRecipe('frosted-aurora', tokens, true, false);
    const material = resolveMaterialRecipe('material-expressive', tokens, true, false);
    const craft = resolveMaterialRecipe('precision-craft', tokens, true, false);

    // Geometry differentiation
    expect(liquid.radii.button).toBe(9999);
    expect(material.radii.hero).toBeGreaterThanOrEqual(26);
    expect(craft.radii.card).toBeLessThanOrEqual(12);
    expect(craft.radii.button).toBeLessThanOrEqual(10);

    // Floating dock vs docked bar
    expect(liquid.floatingTabBar).toBe(true);
    expect(frosted.floatingTabBar).toBe(true);
    expect(material.floatingTabBar).toBe(false);
    expect(craft.floatingTabBar).toBe(false);

    // Ambient mesh only on Liquid Glass & Frosted Aurora
    expect(liquid.ambientMesh.enabled).toBe(true);
    expect(liquid.ambientMesh.variant).toBe('skylight');
    expect(frosted.ambientMesh.enabled).toBe(true);
    expect(frosted.ambientMesh.variant).toBe('aurora');
    expect(material.ambientMesh.enabled).toBe(false);
    expect(craft.ambientMesh.enabled).toBe(false);

    // Material 3 Expressive maps 5 tonal container tokens directly
    expect(material.surfaces.subtle.backgroundColor).toBe(tokens.surfaceLow);
    expect(material.surfaces.card.backgroundColor).toBe(tokens.surfaceContainer);
    expect(material.surfaces.hero.backgroundColor).toBe(tokens.surfaceHigh);
    expect(material.surfaces.chrome.backgroundColor).toBe(tokens.surfaceHighest);
    expect(material.specular.enabled).toBe(false);
  });

  it('disables ambient meshes, specular rims, and hero glows when reducedEffects is enabled', () => {
    const tokens = resolveNativeTheme('velvet-aurora', 'light', 'theme');
    for (const style of DESIGN_STYLES) {
      const reduced = resolveMaterialRecipe(style.id, tokens, false, true);
      expect(reduced.ambientMesh.enabled).toBe(false);
      expect(reduced.specular.enabled).toBe(false);
      expect(reduced.heroGlow.enabled).toBe(false);
    }
  });

  it('resolves valid hex domain accents for every domain across all 10 palettes and both modes', () => {
    for (const theme of COLOR_THEMES) {
      for (const mode of ['light', 'dark'] as const) {
        const isDark = mode === 'dark';
        const tokens = resolveNativeTheme(theme.id, mode, 'theme');
        const map = resolveAllDomainAccents(tokens, isDark);

        for (const domain of ALL_DOMAINS) {
          const single = resolveDomainAccent(domain, tokens, isDark);
          expect(single).toMatch(HEX_6_REGEX);
          expect(map[domain]).toBe(single);
        }
      }
    }
  });

  it('resolves valid surface style specs across all roles and modes', () => {
    for (const mode of ['light', 'dark'] as const) {
      const isDark = mode === 'dark';
      const tokens = resolveNativeTheme('glacier-prism', mode, 'theme');
      for (const style of DESIGN_STYLES) {
        const recipe = resolveMaterialRecipe(style.id, tokens, isDark, false);
        for (const role of ALL_SURFACES) {
          const spec = resolveSurfaceStyle(role, recipe, tokens, tokens.primary);
          expect(spec.backgroundColor).toMatch(/^(#[0-9a-f]{6,8}|rgba\(.+\))$/i);
          expect(spec.borderColor).toMatch(/^(#[0-9a-f]{6,8}|rgba\(.+\))$/i);
          expect(spec.borderWidth).toBeGreaterThanOrEqual(1);
          expect(spec.borderRadius).toBeGreaterThanOrEqual(6);
        }
        // Chrome always stays high-opacity hex8 in glass modes for legibility
        if (style.id === 'liquid-glass' || style.id === 'frosted-aurora') {
          expect(recipe.surfaces.chrome.backgroundColor).toMatch(HEX_8_REGEX);
        }
      }
    }
  });
});
