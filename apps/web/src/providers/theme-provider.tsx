'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { AccentTheme } from '@/lib/types';
import {
  ACCENT_OVERRIDE_STORAGE_KEY,
  COLOR_THEME_STORAGE_KEY,
  DEFAULT_ACCENT_OVERRIDE,
  DEFAULT_COLOR_THEME,
  DEFAULT_DESIGN_STYLE,
  DESIGN_STYLE_STORAGE_KEY,
  LEGACY_ACCENT_STORAGE_KEY,
  REDUCED_EFFECTS_STORAGE_KEY,
  findMatchingSignatureTheme,
  getColorThemeById,
  getSignatureThemeById,
  isValidAccentOverride,
  isValidColorTheme,
  isValidDesignStyle,
  isValidSignatureTheme,
  type AccentOverrideId,
  type ColorThemeId,
  type DesignStyleId,
  type SignatureThemeId,
} from '@/lib/themes';

export type Theme = 'light' | 'dark' | 'system';
export type { ColorThemeId, AccentOverrideId, DesignStyleId, SignatureThemeId };

const VALID_THEMES: readonly Theme[] = ['light', 'dark', 'system'];
const LEGACY_ACCENTS: readonly AccentTheme[] = ['mint', 'cobalt', 'forest', 'ink'];
const BASE_FALLBACK_THEME_ID: ColorThemeId = 'obsidian-mint';

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  resolvedTheme: 'light' | 'dark';
  colorTheme: ColorThemeId;
  setColorTheme: (colorTheme: ColorThemeId) => void;
  designStyle: DesignStyleId;
  setDesignStyle: (designStyle: DesignStyleId) => void;
  accentOverride: AccentOverrideId;
  setAccentOverride: (accent: AccentOverrideId) => void;
  reducedEffects: boolean;
  setReducedEffects: (reduced: boolean) => void;
  activeSignatureTheme: SignatureThemeId | null;
  applySignatureTheme: (id: SignatureThemeId) => void;
  resetAppearance: () => void;
  /** Backward-compatible alias mapped cleanly to accentOverride */
  accent: AccentTheme;
  /** Backward-compatible alias mapped cleanly to setAccentOverride */
  setAccent: (accent: AccentTheme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function safeStorageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

function applyColorThemeToDom(colorTheme: ColorThemeId): void {
  const root = window.document.documentElement;
  if (colorTheme === BASE_FALLBACK_THEME_ID) {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', colorTheme);
  }
}

function applyDesignStyleToDom(designStyle: DesignStyleId): void {
  window.document.documentElement.setAttribute('data-style', designStyle);
}

function applyAccentOverrideToDom(accentOverride: AccentOverrideId): void {
  const root = window.document.documentElement;
  if (accentOverride === DEFAULT_ACCENT_OVERRIDE) {
    root.removeAttribute('data-accent');
  } else {
    root.setAttribute('data-accent', accentOverride);
  }
}

function applyReducedEffectsToDom(reduced: boolean): void {
  const root = window.document.documentElement;
  if (reduced) {
    root.setAttribute('data-effects', 'reduced');
  } else {
    root.removeAttribute('data-effects');
  }
}

function updateThemeColorMeta(colorTheme: ColorThemeId, resolved: 'light' | 'dark'): void {
  const definition = getColorThemeById(colorTheme);
  const nextColor = resolved === 'dark' ? definition.themeColorDark : definition.themeColorLight;
  const metas = window.document.querySelectorAll('meta[name="theme-color"]');

  if (metas.length > 0) {
    metas.forEach((meta) => {
      meta.setAttribute('content', nextColor);
    });
  } else {
    const meta = window.document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = nextColor;
    window.document.head.appendChild(meta);
  }
}

function resolveStoredTheme(): Theme | null {
  const rawTheme = safeStorageGet('theme');
  if (rawTheme === 'auto') {
    safeStorageSet('theme', 'system');
    return 'system';
  }
  if (rawTheme && VALID_THEMES.includes(rawTheme as Theme)) {
    return rawTheme as Theme;
  }
  return null;
}

function resolveStoredAccentOverride(): AccentOverrideId {
  const rawAccentOverride = safeStorageGet(ACCENT_OVERRIDE_STORAGE_KEY);
  if (isValidAccentOverride(rawAccentOverride)) return rawAccentOverride;

  const legacyAccent = safeStorageGet(LEGACY_ACCENT_STORAGE_KEY);
  if (!legacyAccent || legacyAccent === 'mint') return DEFAULT_ACCENT_OVERRIDE;
  if (!isValidAccentOverride(legacyAccent)) return DEFAULT_ACCENT_OVERRIDE;

  safeStorageSet(ACCENT_OVERRIDE_STORAGE_KEY, legacyAccent);
  return legacyAccent;
}

function resolveStoredColorTheme(): ColorThemeId {
  const raw = safeStorageGet(COLOR_THEME_STORAGE_KEY);
  return isValidColorTheme(raw) ? raw : DEFAULT_COLOR_THEME;
}

function resolveStoredDesignStyle(): DesignStyleId {
  const raw = safeStorageGet(DESIGN_STYLE_STORAGE_KEY);
  return isValidDesignStyle(raw) ? raw : DEFAULT_DESIGN_STYLE;
}

function resolveStoredReducedEffects(): boolean {
  return safeStorageGet(REDUCED_EFFECTS_STORAGE_KEY) === 'true';
}

function useSurfaceThemeSync(
  theme: Theme,
  mounted: boolean,
  setResolvedTheme: (t: 'light' | 'dark') => void
) {
  useEffect(() => {
    if (!mounted) return;
    const root = window.document.documentElement;
    const applySurface = (isDark: boolean) => {
      root.classList.remove('light', 'dark', 'theme-morning', 'theme-afternoon', 'theme-night');
      const nextResolved: 'light' | 'dark' = isDark ? 'dark' : 'light';
      root.classList.add(nextResolved);
      setResolvedTheme(nextResolved);
    };

    if (theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      applySurface(mediaQuery.matches);
      const handleChange = (e: MediaQueryListEvent) => applySurface(e.matches);
      mediaQuery.addEventListener('change', handleChange);
      safeStorageSet('theme', 'system');
      return () => mediaQuery.removeEventListener('change', handleChange);
    }

    applySurface(theme === 'dark');
    safeStorageSet('theme', theme);
  }, [theme, mounted, setResolvedTheme]);
}

function useAppearanceEffects(params: {
  mounted: boolean;
  colorTheme: ColorThemeId;
  designStyle: DesignStyleId;
  resolvedTheme: 'light' | 'dark';
  accentOverride: AccentOverrideId;
  reducedEffects: boolean;
}) {
  const { mounted, colorTheme, designStyle, resolvedTheme, accentOverride, reducedEffects } = params;

  useEffect(() => {
    if (!mounted) return;
    applyColorThemeToDom(colorTheme);
    safeStorageSet(COLOR_THEME_STORAGE_KEY, colorTheme);
    updateThemeColorMeta(colorTheme, resolvedTheme);
  }, [colorTheme, resolvedTheme, mounted]);

  useEffect(() => {
    if (!mounted) return;
    applyDesignStyleToDom(designStyle);
    safeStorageSet(DESIGN_STYLE_STORAGE_KEY, designStyle);
  }, [designStyle, mounted]);

  useEffect(() => {
    if (!mounted) return;
    applyAccentOverrideToDom(accentOverride);
    safeStorageSet(ACCENT_OVERRIDE_STORAGE_KEY, accentOverride);
  }, [accentOverride, mounted]);

  useEffect(() => {
    if (!mounted) return;
    applyReducedEffectsToDom(reducedEffects);
    safeStorageSet(REDUCED_EFFECTS_STORAGE_KEY, reducedEffects ? 'true' : 'false');
  }, [reducedEffects, mounted]);
}

function useInitialThemeLoad(params: {
  setThemeState: (t: Theme) => void;
  setColorThemeState: (c: ColorThemeId) => void;
  setDesignStyleState: (s: DesignStyleId) => void;
  setAccentOverrideState: (a: AccentOverrideId) => void;
  setReducedEffectsState: (r: boolean) => void;
  setMounted: (m: boolean) => void;
}) {
  const {
    setThemeState,
    setColorThemeState,
    setDesignStyleState,
    setAccentOverrideState,
    setReducedEffectsState,
    setMounted,
  } = params;

  useEffect(() => {
    const initialTheme = resolveStoredTheme();
    if (initialTheme) setThemeState(initialTheme);

    const initialColorTheme = resolveStoredColorTheme();
    setColorThemeState(initialColorTheme);
    applyColorThemeToDom(initialColorTheme);

    const initialDesignStyle = resolveStoredDesignStyle();
    setDesignStyleState(initialDesignStyle);
    applyDesignStyleToDom(initialDesignStyle);

    const initialAccentOverride = resolveStoredAccentOverride();
    setAccentOverrideState(initialAccentOverride);
    applyAccentOverrideToDom(initialAccentOverride);

    const initialReduced = resolveStoredReducedEffects();
    setReducedEffectsState(initialReduced);
    applyReducedEffectsToDom(initialReduced);

    setMounted(true);
  }, [
    setThemeState,
    setColorThemeState,
    setDesignStyleState,
    setAccentOverrideState,
    setReducedEffectsState,
    setMounted,
  ]);
}

function saveWindowSetting(key: string, value: string, domApplier?: () => void) {
  if (typeof window === 'undefined') return;
  safeStorageSet(key, value);
  domApplier?.();
}

function useThemeCallbacks() {
  const [theme, setThemeState] = useState<Theme>('system');
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light');
  const [colorTheme, setColorThemeState] = useState<ColorThemeId>(DEFAULT_COLOR_THEME);
  const [designStyle, setDesignStyleState] = useState<DesignStyleId>(DEFAULT_DESIGN_STYLE);
  const [accentOverride, setAccentOverrideState] = useState<AccentOverrideId>(DEFAULT_ACCENT_OVERRIDE);
  const [reducedEffects, setReducedEffectsState] = useState<boolean>(false);
  const [mounted, setMounted] = useState(false);

  useInitialThemeLoad({
    setThemeState,
    setColorThemeState,
    setDesignStyleState,
    setAccentOverrideState,
    setReducedEffectsState,
    setMounted,
  });
  useSurfaceThemeSync(theme, mounted, setResolvedTheme);
  useAppearanceEffects({ mounted, colorTheme, designStyle, resolvedTheme, accentOverride, reducedEffects });

  const setTheme = useCallback((nextTheme: Theme) => {
    if (!VALID_THEMES.includes(nextTheme)) return;
    setThemeState(nextTheme);
    saveWindowSetting('theme', nextTheme);
  }, []);

  const setColorTheme = useCallback((nextColorTheme: ColorThemeId) => {
    if (!isValidColorTheme(nextColorTheme)) return;
    setColorThemeState(nextColorTheme);
    saveWindowSetting(COLOR_THEME_STORAGE_KEY, nextColorTheme, () => applyColorThemeToDom(nextColorTheme));
  }, []);

  const setDesignStyle = useCallback((nextDesignStyle: DesignStyleId) => {
    if (!isValidDesignStyle(nextDesignStyle)) return;
    setDesignStyleState(nextDesignStyle);
    saveWindowSetting(DESIGN_STYLE_STORAGE_KEY, nextDesignStyle, () => applyDesignStyleToDom(nextDesignStyle));
  }, []);

  const setAccentOverride = useCallback((nextAccent: AccentOverrideId) => {
    if (!isValidAccentOverride(nextAccent)) return;
    setAccentOverrideState(nextAccent);
    saveWindowSetting(ACCENT_OVERRIDE_STORAGE_KEY, nextAccent, () => applyAccentOverrideToDom(nextAccent));
  }, []);

  const setReducedEffects = useCallback((nextReduced: boolean) => {
    setReducedEffectsState(nextReduced);
    saveWindowSetting(
      REDUCED_EFFECTS_STORAGE_KEY,
      nextReduced ? 'true' : 'false',
      () => applyReducedEffectsToDom(nextReduced)
    );
  }, []);

  const applySignatureTheme = useCallback((id: SignatureThemeId) => {
    if (!isValidSignatureTheme(id)) return;
    const preset = getSignatureThemeById(id);
    setDesignStyleState(preset.styleId);
    setColorThemeState(preset.colorThemeId);
    setAccentOverrideState(preset.accentId);
    saveWindowSetting(DESIGN_STYLE_STORAGE_KEY, preset.styleId, () => applyDesignStyleToDom(preset.styleId));
    saveWindowSetting(COLOR_THEME_STORAGE_KEY, preset.colorThemeId, () => applyColorThemeToDom(preset.colorThemeId));
    saveWindowSetting(ACCENT_OVERRIDE_STORAGE_KEY, preset.accentId, () => applyAccentOverrideToDom(preset.accentId));
  }, []);

  const resetAppearance = useCallback(() => {
    setDesignStyleState(DEFAULT_DESIGN_STYLE);
    setColorThemeState(DEFAULT_COLOR_THEME);
    setAccentOverrideState(DEFAULT_ACCENT_OVERRIDE);
    setReducedEffectsState(false);
    saveWindowSetting(DESIGN_STYLE_STORAGE_KEY, DEFAULT_DESIGN_STYLE, () => applyDesignStyleToDom(DEFAULT_DESIGN_STYLE));
    saveWindowSetting(COLOR_THEME_STORAGE_KEY, DEFAULT_COLOR_THEME, () => applyColorThemeToDom(DEFAULT_COLOR_THEME));
    saveWindowSetting(ACCENT_OVERRIDE_STORAGE_KEY, DEFAULT_ACCENT_OVERRIDE, () => applyAccentOverrideToDom(DEFAULT_ACCENT_OVERRIDE));
    saveWindowSetting(REDUCED_EFFECTS_STORAGE_KEY, 'false', () => applyReducedEffectsToDom(false));
  }, []);

  const activeSignatureTheme = useMemo(
    () => findMatchingSignatureTheme(designStyle, colorTheme, accentOverride),
    [designStyle, colorTheme, accentOverride]
  );

  const accent: AccentTheme = LEGACY_ACCENTS.includes(accentOverride as AccentTheme)
    ? (accentOverride as AccentTheme)
    : 'mint';

  const setAccent = useCallback(
    (nextAccent: AccentTheme) => {
      if (!LEGACY_ACCENTS.includes(nextAccent)) return;
      setAccentOverride(nextAccent);
    },
    [setAccentOverride]
  );

  return useMemo<ThemeContextType>(
    () => ({
      theme,
      setTheme,
      resolvedTheme,
      colorTheme,
      setColorTheme,
      designStyle,
      setDesignStyle,
      accentOverride,
      setAccentOverride,
      reducedEffects,
      setReducedEffects,
      activeSignatureTheme,
      applySignatureTheme,
      resetAppearance,
      accent,
      setAccent,
    }),
    [
      theme,
      setTheme,
      resolvedTheme,
      colorTheme,
      setColorTheme,
      designStyle,
      setDesignStyle,
      accentOverride,
      setAccentOverride,
      reducedEffects,
      setReducedEffects,
      activeSignatureTheme,
      applySignatureTheme,
      resetAppearance,
      accent,
      setAccent,
    ]
  );
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const contextValue = useThemeCallbacks();
  return <ThemeContext.Provider value={contextValue}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
