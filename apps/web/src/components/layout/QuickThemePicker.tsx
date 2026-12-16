'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Monitor, Moon, Palette, Sparkles, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useTheme } from '@/providers/theme-provider';
import { useFeedback } from '@/hooks/use-feedback';
import {
  DESIGN_STYLES,
  SIGNATURE_THEMES,
  getColorThemeById,
} from '@/lib/themes';

const MODE_OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'Auto', icon: Monitor },
] as const;

export function QuickThemePicker() {
  const [open, setOpen] = useState(false);
  const {
    theme,
    setTheme,
    resolvedTheme,
    designStyle,
    setDesignStyle,
    activeSignatureTheme,
    applySignatureTheme,
  } = useTheme();
  const feedback = useFeedback();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9 text-muted-foreground hover:text-foreground"
          title="Themes & Design Style"
          aria-label="Open quick theme picker"
        >
          <Palette className="h-[18px] w-[18px]" />
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" sideOffset={10} className="w-[368px] max-w-[calc(100vw-1.5rem)] p-3.5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="text-xs font-semibold text-foreground tracking-tight">Theme Studio</span>
          </div>
          <div role="radiogroup" aria-label="Surface mode" className="inline-flex items-center rounded-full bg-muted/70 p-0.5 border border-border/60">
            {MODE_OPTIONS.map((opt) => {
              const active = theme === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    feedback.toggle(opt.value === 'dark');
                    setTheme(opt.value);
                  }}
                  className={cn(
                    'px-2 py-1 rounded-full inline-flex items-center gap-1 text-[11px] font-medium transition-all',
                    active ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <opt.icon className="w-3 h-3" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] font-medium text-muted-foreground">Signature Themes</span>
          <div className="grid grid-cols-2 gap-1.5">
            {SIGNATURE_THEMES.map((preset) => {
              const palette = getColorThemeById(preset.colorThemeId);
              const preview = resolvedTheme === 'dark' ? palette.darkPreview : palette.lightPreview;
              const isSelected = activeSignatureTheme === preset.id;

              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    feedback.tap();
                    applySignatureTheme(preset.id);
                  }}
                  className={cn(
                    'flex items-center gap-2 p-2 rounded-xl border text-left transition-all active:scale-[0.98]',
                    isSelected
                      ? 'border-primary bg-primary/10'
                      : 'border-border/70 bg-card/60 hover:bg-muted/60 hover:border-foreground/20'
                  )}
                >
                  <span
                    className="w-6 h-6 rounded-lg border shrink-0 flex items-center justify-center relative overflow-hidden"
                    style={{ backgroundColor: preview.bg, borderColor: preview.border }}
                    aria-hidden="true"
                  >
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: preview.primary }} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold text-foreground truncate">{preset.name}</span>
                      {isSelected && <Check className="w-3 h-3 text-primary shrink-0 stroke-[3]" />}
                    </div>
                    <span className="text-[10px] text-muted-foreground block truncate">
                      {preset.styleId === 'liquid-glass'
                        ? 'Liquid'
                        : preset.styleId === 'frosted-aurora'
                          ? 'Frosted'
                          : preset.styleId === 'material-expressive'
                            ? 'Material 3'
                            : 'Craft'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5 pt-1 border-t border-border/60">
          <span className="text-[11px] font-medium text-muted-foreground">Material Style</span>
          <div className="grid grid-cols-4 gap-1">
            {DESIGN_STYLES.map((style) => {
              const active = designStyle === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => {
                    feedback.tap();
                    setDesignStyle(style.id);
                  }}
                  className={cn(
                    'px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-all text-center truncate',
                    active
                      ? 'border-primary bg-primary/12 text-foreground'
                      : 'border-border/60 text-muted-foreground hover:text-foreground hover:bg-muted/50'
                  )}
                >
                  {style.shortName}
                </button>
              );
            })}
          </div>
        </div>

        <Link
          href="/settings#appearance"
          onClick={() => {
            feedback.tap();
            setOpen(false);
          }}
          className="flex items-center justify-between px-3 py-2 rounded-xl bg-muted/60 hover:bg-muted text-xs font-medium text-foreground transition-colors"
        >
          <span>Full Theme Studio &amp; 10 Palettes</span>
          <ArrowRight className="w-3.5 h-3.5 text-primary" />
        </Link>
      </PopoverContent>
    </Popover>
  );
}
