'use client';

import React from 'react';
import { Check, Monitor, Moon, Palette, RotateCcw, Sparkles, Sun, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  ACCENT_OVERRIDES,
  COLOR_THEMES,
  DEFAULT_ACCENT_OVERRIDE,
  DEFAULT_COLOR_THEME,
  DEFAULT_DESIGN_STYLE,
  getColorThemeById,
  type AccentOverrideId,
  type ColorThemeId,
  type DesignStyleId,
  type SignatureThemeId,
} from '@/lib/themes';
import { LiveThemePreviewStrip } from './theme-studio/LiveThemePreviewStrip';
import { SignatureThemeGallery } from './theme-studio/SignatureThemeGallery';
import { MaterialStyleSelector } from './theme-studio/MaterialStyleSelector';

const SURFACE_MODES = [
  { value: 'light', icon: Sun, label: 'Light' },
  { value: 'dark', icon: Moon, label: 'Dark' },
  { value: 'system', icon: Monitor, label: 'System' },
] as const;

function SurfaceModeSelector(params: {
  activeMode: string | undefined;
  activeResolved: string | undefined;
  setTheme: (mode: 'light' | 'dark' | 'system') => void;
}) {
  const modeLabel =
    params.activeMode === 'system'
      ? `Following OS (${params.activeResolved === 'dark' ? 'Dark' : 'Light'})`
      : params.activeMode === 'dark'
        ? 'Dark mode'
        : 'Light mode';

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">Brightness Mode</span>
        <span className="text-xs text-muted-foreground">{modeLabel}</span>
      </div>
      <div role="radiogroup" aria-label="Surface mode" className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-muted/60 border border-border/60">
        {SURFACE_MODES.map((opt) => {
          const isSelected = params.activeMode === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => params.setTheme(opt.value)}
              className={cn(
                'min-h-[38px] px-3 py-1.5 rounded-lg flex items-center justify-center gap-2 text-xs font-medium whitespace-nowrap transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]',
                isSelected ? 'bg-card text-foreground shadow-xs border border-border' : 'text-muted-foreground hover:text-foreground border border-transparent'
              )}
            >
              <opt.icon className="w-3.5 h-3.5 shrink-0" />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ThemePaletteGallery(params: {
  activeColorTheme: ColorThemeId;
  activeResolved: string | undefined;
  activeThemeName: string;
  setColorTheme: (id: ColorThemeId) => void;
}) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">Color Palette (10 OKLCH Palettes)</span>
        <span className="text-xs font-medium text-foreground">{params.activeThemeName}</span>
      </div>
      <div role="radiogroup" aria-label="Theme palette" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {COLOR_THEMES.map((item) => {
          const isSelected = params.activeColorTheme === item.id;
          const preview = params.activeResolved === 'dark' ? item.darkPreview : item.lightPreview;
          return (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => params.setColorTheme(item.id)}
              className={cn(
                'group relative flex flex-col text-left rounded-xl overflow-hidden border transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.98]',
                isSelected ? 'border-primary ring-1 ring-primary/30 shadow-xs' : 'border-border hover:border-foreground/25'
              )}
            >
              <div className="w-full p-2 border-b" style={{ backgroundColor: preview.bg, borderColor: preview.border }} aria-hidden="true">
                <div className="rounded-lg p-1.5 space-y-1.5 border" style={{ backgroundColor: preview.card, borderColor: preview.border }}>
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="h-1.5 w-9 rounded-sm opacity-35" style={{ backgroundColor: params.activeResolved === 'dark' ? '#e5e7eb' : '#1f2937' }} />
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: preview.secondary }} />
                  </div>
                  <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: preview.border }}>
                    <div className="h-full w-2/3 rounded-full" style={{ backgroundColor: preview.primary }} />
                  </div>
                </div>
              </div>
              <div className="p-2 bg-card flex items-start justify-between gap-1.5 flex-1">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-foreground leading-snug truncate">{item.name}</p>
                  <p className="text-[10px] text-muted-foreground leading-tight mt-0.5 line-clamp-1">{item.tagline}</p>
                </div>
                {isSelected && (
                  <span className="w-3.5 h-3.5 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AccentOverrideRow(params: {
  activeAccentOverride: AccentOverrideId;
  activeResolved: string | undefined;
  activeThemePreview: { primary: string; secondary: string };
  setAccentOverride: (id: AccentOverrideId) => void;
}) {
  return (
    <div className="space-y-2.5 pt-4 border-t border-border/60">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">Accent Color Override</span>
        <span className="text-[11px] text-muted-foreground">Optional override across all styles</span>
      </div>

      <div role="radiogroup" aria-label="Accent color override" className="flex flex-wrap items-center gap-2">
        {ACCENT_OVERRIDES.map((item) => {
          const isSelected = params.activeAccentOverride === item.id;
          const swatchColor = params.activeResolved === 'dark' ? item.swatchDark : item.swatchLight;
          const checkColor = item.id === 'ink' && params.activeResolved === 'dark' ? 'text-zinc-950' : 'text-white';

          return (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => params.setAccentOverride(item.id)}
              title={item.label}
              className={cn(
                'min-h-[34px] pl-2 pr-3 py-1 rounded-full inline-flex items-center gap-2 border text-xs font-medium whitespace-nowrap transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]',
                isSelected ? 'border-primary bg-primary/10 text-foreground' : 'border-border bg-muted/30 hover:bg-muted/60 text-muted-foreground hover:text-foreground'
              )}
            >
              {item.id === 'theme' ? (
                <span className="relative flex items-center justify-center w-3.5 h-3.5 rounded-full overflow-hidden border border-border/80 shrink-0" aria-hidden="true">
                  <span className="w-1/2 h-full" style={{ backgroundColor: params.activeThemePreview.primary }} />
                  <span className="w-1/2 h-full" style={{ backgroundColor: params.activeThemePreview.secondary }} />
                </span>
              ) : (
                <span className="relative flex items-center justify-center w-3.5 h-3.5 rounded-full border border-black/15 dark:border-white/20 shrink-0" style={{ backgroundColor: swatchColor }} aria-hidden="true">
                  {isSelected && <Check className={cn('w-2.5 h-2.5 stroke-[3]', checkColor)} />}
                </span>
              )}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function EffectsPerformanceRow(params: {
  reducedEffects: boolean;
  setReducedEffects: (reduced: boolean) => void;
}) {
  return (
    <div className="pt-4 border-t border-border/60 flex items-center justify-between gap-4">
      <div className="flex items-start gap-2.5 min-w-0">
        <div className="p-1.5 rounded-lg bg-muted text-muted-foreground shrink-0 mt-0.5">
          <Zap className="w-3.5 h-3.5" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-foreground">Glass &amp; Ambient Effects</p>
          <p className="text-[11px] text-muted-foreground leading-snug">
            {params.reducedEffects
              ? 'Reduced Transparency active — solid high-contrast surfaces with zero blur.'
              : 'Smart 60fps Glass Budget — real blur on floating chrome, zero-blur satin cards.'}
          </p>
        </div>
      </div>

      <div role="radiogroup" aria-label="Visual effects mode" className="inline-flex items-center rounded-full bg-muted/70 p-0.5 border border-border/60 shrink-0">
        <button
          type="button"
          role="radio"
          aria-checked={!params.reducedEffects}
          onClick={() => params.setReducedEffects(false)}
          className={cn(
            'px-2.5 py-1 rounded-full text-[11px] font-medium transition-all',
            !params.reducedEffects ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          Full
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={params.reducedEffects}
          onClick={() => params.setReducedEffects(true)}
          className={cn(
            'px-2.5 py-1 rounded-full text-[11px] font-medium transition-all',
            params.reducedEffects ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          Reduced
        </button>
      </div>
    </div>
  );
}

export function AppearanceSettingsCard(params: {
  mounted: boolean;
  theme?: string;
  setTheme: (mode: 'light' | 'dark' | 'system') => void;
  resolvedTheme?: string;
  colorTheme: ColorThemeId;
  setColorTheme: (id: ColorThemeId) => void;
  designStyle: DesignStyleId;
  setDesignStyle: (style: DesignStyleId) => void;
  accentOverride: AccentOverrideId;
  setAccentOverride: (id: AccentOverrideId) => void;
  reducedEffects: boolean;
  setReducedEffects: (reduced: boolean) => void;
  activeSignatureTheme: SignatureThemeId | null;
  applySignatureTheme: (id: SignatureThemeId) => void;
  resetAppearance: () => void;
}) {
  const activeMode = params.mounted ? params.theme : 'system';
  const activeResolved = params.mounted ? params.resolvedTheme : 'light';
  const activeColorTheme = params.mounted ? params.colorTheme : DEFAULT_COLOR_THEME;
  const activeDesignStyle = params.mounted ? params.designStyle : DEFAULT_DESIGN_STYLE;
  const activeAccentOverride = params.mounted ? params.accentOverride : DEFAULT_ACCENT_OVERRIDE;
  const activeReducedEffects = params.mounted ? params.reducedEffects : false;
  const activeSignature = params.mounted ? params.activeSignatureTheme : null;

  const activeThemeMeta = getColorThemeById(activeColorTheme);
  const activeThemePreview = activeResolved === 'dark' ? activeThemeMeta.darkPreview : activeThemeMeta.lightPreview;
  const isCustomized =
    params.mounted &&
    (activeColorTheme !== DEFAULT_COLOR_THEME ||
      activeDesignStyle !== DEFAULT_DESIGN_STYLE ||
      activeAccentOverride !== DEFAULT_ACCENT_OVERRIDE ||
      activeReducedEffects);

  return (
    <section id="appearance" data-surface="hero" className="surface-hero p-5 sm:p-6 scroll-mt-24">
      <div className="flex items-start justify-between gap-3 pb-5 border-b border-border/60">
        <div className="flex items-start gap-3 min-w-0">
          <div className="p-2 rounded-xl bg-primary/12 text-primary border border-primary/20 shrink-0">
            <Palette className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-foreground tracking-tight">Theme Studio</h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/10 text-primary">
                <Sparkles className="w-2.5 h-2.5" />
                4 Styles · 10 Palettes
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Switch between Liquid Glass, Frosted Aurora, Material 3 Expressive, and Precision Craft in Light or Dark mode
            </p>
          </div>
        </div>

        {isCustomized && (
          <button
            type="button"
            onClick={params.resetAppearance}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors rounded-full px-3 py-1.5 border border-border/70 hover:bg-muted/60 outline-none focus-visible:ring-2 focus-visible:ring-ring whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      <div className="space-y-6 pt-5">
        <LiveThemePreviewStrip
          designStyle={activeDesignStyle}
          colorTheme={activeColorTheme}
          resolvedTheme={activeResolved}
          reducedEffects={activeReducedEffects}
        />

        <SurfaceModeSelector
          activeMode={activeMode}
          activeResolved={activeResolved}
          setTheme={params.setTheme}
        />

        <SignatureThemeGallery
          activeSignatureTheme={activeSignature}
          activeResolved={activeResolved}
          onApplySignatureTheme={params.applySignatureTheme}
        />

        <div className="pt-4 border-t border-border/60 space-y-5">
          <MaterialStyleSelector
            activeStyle={activeDesignStyle}
            onSelectStyle={params.setDesignStyle}
          />

          <ThemePaletteGallery
            activeColorTheme={activeColorTheme}
            activeResolved={activeResolved}
            activeThemeName={activeThemeMeta.name}
            setColorTheme={params.setColorTheme}
          />

          <AccentOverrideRow
            activeAccentOverride={activeAccentOverride}
            activeResolved={activeResolved}
            activeThemePreview={activeThemePreview}
            setAccentOverride={params.setAccentOverride}
          />

          <EffectsPerformanceRow
            reducedEffects={activeReducedEffects}
            setReducedEffects={params.setReducedEffects}
          />
        </div>
      </div>
    </section>
  );
}
