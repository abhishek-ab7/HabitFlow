import { render, screen, act, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider, useTheme } from '../theme-provider';
import {
  ACCENT_OVERRIDE_STORAGE_KEY,
  COLOR_THEMES,
  COLOR_THEME_STORAGE_KEY,
  DESIGN_STYLE_STORAGE_KEY,
  LEGACY_ACCENT_STORAGE_KEY,
  REDUCED_EFFECTS_STORAGE_KEY,
} from '@/lib/themes';

function ThemeTestHarness() {
  const {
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
  } = useTheme();

  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <span data-testid="resolved-theme">{resolvedTheme}</span>
      <span data-testid="color-theme">{colorTheme}</span>
      <span data-testid="design-style">{designStyle}</span>
      <span data-testid="accent-override">{accentOverride}</span>
      <span data-testid="reduced-effects">{String(reducedEffects)}</span>
      <span data-testid="signature-theme">{activeSignatureTheme ?? 'custom'}</span>
      <span data-testid="legacy-accent">{accent}</span>

      <button type="button" onClick={() => setTheme('dark')}>set-dark</button>
      <button type="button" onClick={() => setTheme('light')}>set-light</button>
      <button type="button" onClick={() => setColorTheme('warm-stone-forest')}>set-warm-stone</button>
      <button type="button" onClick={() => setColorTheme('obsidian-mint')}>set-obsidian-mint</button>
      <button type="button" onClick={() => setDesignStyle('material-expressive')}>set-style-material</button>
      <button type="button" onClick={() => setDesignStyle('frosted-aurora')}>set-style-frosted</button>
      <button type="button" onClick={() => setAccentOverride('cobalt')}>set-accent-cobalt</button>
      <button type="button" onClick={() => setAccentOverride('theme')}>set-accent-theme</button>
      <button type="button" onClick={() => setReducedEffects(true)}>enable-reduced-effects</button>
      <button type="button" onClick={() => setReducedEffects(false)}>disable-reduced-effects</button>
      <button type="button" onClick={() => applySignatureTheme('frosted-aurora')}>apply-frosted-aurora</button>
      <button type="button" onClick={() => setAccent('forest')}>set-legacy-forest</button>
      <button type="button" onClick={() => resetAppearance()}>reset-appearance</button>
    </div>
  );
}

describe('ThemeProvider multi-material, palette, signature & accent override system', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-style');
    document.documentElement.removeAttribute('data-accent');
    document.documentElement.removeAttribute('data-effects');
    document.head.querySelectorAll('meta[name="theme-color"]').forEach((el) => el.remove());

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  it('defaults to system brightness, glacier-prism palette, liquid-glass style, and liquid-glacier signature', () => {
    render(
      <ThemeProvider>
        <ThemeTestHarness />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme').textContent).toBe('system');
    expect(screen.getByTestId('color-theme').textContent).toBe('glacier-prism');
    expect(screen.getByTestId('design-style').textContent).toBe('liquid-glass');
    expect(screen.getByTestId('accent-override').textContent).toBe('theme');
    expect(screen.getByTestId('reduced-effects').textContent).toBe('false');
    expect(screen.getByTestId('signature-theme').textContent).toBe('liquid-glacier');
    expect(screen.getByTestId('legacy-accent').textContent).toBe('mint');

    expect(document.documentElement.getAttribute('data-theme')).toBe('glacier-prism');
    expect(document.documentElement.getAttribute('data-style')).toBe('liquid-glass');
    expect(document.documentElement.hasAttribute('data-accent')).toBe(false);
    expect(document.documentElement.hasAttribute('data-effects')).toBe(false);
  });

  it('switches colorTheme, designStyle, accentOverride, and reducedEffects independently and resets cleanly', () => {
    render(
      <ThemeProvider>
        <ThemeTestHarness />
      </ThemeProvider>
    );

    act(() => {
      fireEvent.click(screen.getByText('set-dark'));
      fireEvent.click(screen.getByText('set-warm-stone'));
      fireEvent.click(screen.getByText('set-style-material'));
    });

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('warm-stone-forest');
    expect(document.documentElement.getAttribute('data-style')).toBe('material-expressive');
    expect(localStorage.getItem(COLOR_THEME_STORAGE_KEY)).toBe('warm-stone-forest');
    expect(localStorage.getItem(DESIGN_STYLE_STORAGE_KEY)).toBe('material-expressive');
    expect(screen.getByTestId('signature-theme').textContent).toBe('custom');

    const warmStoneDef = COLOR_THEMES.find((t) => t.id === 'warm-stone-forest')!;
    const meta = document.head.querySelector('meta[name="theme-color"]');
    expect(meta?.getAttribute('content')).toBe(warmStoneDef.themeColorDark);

    act(() => {
      fireEvent.click(screen.getByText('set-accent-cobalt'));
      fireEvent.click(screen.getByText('enable-reduced-effects'));
    });

    expect(document.documentElement.getAttribute('data-accent')).toBe('cobalt');
    expect(document.documentElement.getAttribute('data-effects')).toBe('reduced');
    expect(localStorage.getItem(ACCENT_OVERRIDE_STORAGE_KEY)).toBe('cobalt');
    expect(localStorage.getItem(REDUCED_EFFECTS_STORAGE_KEY)).toBe('true');

    act(() => {
      fireEvent.click(screen.getByText('apply-frosted-aurora'));
    });

    expect(screen.getByTestId('design-style').textContent).toBe('frosted-aurora');
    expect(screen.getByTestId('color-theme').textContent).toBe('velvet-aurora');
    expect(screen.getByTestId('accent-override').textContent).toBe('theme');
    expect(screen.getByTestId('signature-theme').textContent).toBe('frosted-aurora');
    expect(document.documentElement.getAttribute('data-style')).toBe('frosted-aurora');
    expect(document.documentElement.getAttribute('data-theme')).toBe('velvet-aurora');
    expect(document.documentElement.hasAttribute('data-accent')).toBe(false);

    act(() => {
      fireEvent.click(screen.getByText('set-obsidian-mint'));
    });
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);

    act(() => {
      fireEvent.click(screen.getByText('reset-appearance'));
    });

    expect(screen.getByTestId('color-theme').textContent).toBe('glacier-prism');
    expect(screen.getByTestId('design-style').textContent).toBe('liquid-glass');
    expect(screen.getByTestId('accent-override').textContent).toBe('theme');
    expect(screen.getByTestId('reduced-effects').textContent).toBe('false');
    expect(document.documentElement.getAttribute('data-theme')).toBe('glacier-prism');
    expect(document.documentElement.getAttribute('data-style')).toBe('liquid-glass');
    expect(document.documentElement.hasAttribute('data-accent')).toBe(false);
    expect(document.documentElement.hasAttribute('data-effects')).toBe(false);
  });

  it('migrates legacy auto theme and habitflow_accent keys and ignores corrupted values', () => {
    localStorage.setItem('theme', 'auto');
    localStorage.setItem(COLOR_THEME_STORAGE_KEY, 'not-a-real-theme');
    localStorage.setItem(DESIGN_STYLE_STORAGE_KEY, 'not-a-real-style');
    localStorage.setItem(LEGACY_ACCENT_STORAGE_KEY, 'cobalt');

    render(
      <ThemeProvider>
        <ThemeTestHarness />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme').textContent).toBe('system');
    expect(localStorage.getItem('theme')).toBe('system');
    expect(screen.getByTestId('color-theme').textContent).toBe('glacier-prism');
    expect(screen.getByTestId('design-style').textContent).toBe('liquid-glass');
    expect(screen.getByTestId('accent-override').textContent).toBe('cobalt');
    expect(document.documentElement.getAttribute('data-accent')).toBe('cobalt');
  });

  it('preserves backward-compatible setAccent API', () => {
    render(
      <ThemeProvider>
        <ThemeTestHarness />
      </ThemeProvider>
    );

    act(() => {
      fireEvent.click(screen.getByText('set-legacy-forest'));
    });

    expect(screen.getByTestId('accent-override').textContent).toBe('forest');
    expect(screen.getByTestId('legacy-accent').textContent).toBe('forest');
    expect(document.documentElement.getAttribute('data-accent')).toBe('forest');
  });
});
