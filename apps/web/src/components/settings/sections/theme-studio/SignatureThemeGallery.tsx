'use client';

import React from 'react';
import { Check, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  SIGNATURE_THEMES,
  getColorThemeById,
  getDesignStyleById,
  type SignatureThemeId,
} from '@/lib/themes';

export function SignatureThemeGallery(params: {
  activeSignatureTheme: SignatureThemeId | null;
  activeResolved: string | undefined;
  onApplySignatureTheme: (id: SignatureThemeId) => void;
}) {
  const isDark = params.activeResolved === 'dark';

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-primary" />
          <span className="text-xs font-semibold text-foreground">Curated Signature Themes</span>
        </div>
        <span className="text-[11px] text-muted-foreground">
          {params.activeSignatureTheme ? '1-click curated preset active' : 'Custom mix active'}
        </span>
      </div>

      <div role="radiogroup" aria-label="Signature themes" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {SIGNATURE_THEMES.map((preset) => {
          const palette = getColorThemeById(preset.colorThemeId);
          const style = getDesignStyleById(preset.styleId);
          const preview = isDark ? palette.darkPreview : palette.lightPreview;
          const isSelected = params.activeSignatureTheme === preset.id;
          const isGlass = preset.styleId === 'liquid-glass' || preset.styleId === 'frosted-aurora';
          const isMaterial = preset.styleId === 'material-expressive';

          return (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => params.onApplySignatureTheme(preset.id)}
              className={cn(
                'group relative flex flex-col text-left rounded-2xl overflow-hidden border transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.985]',
                isSelected
                  ? 'border-primary ring-2 ring-primary/25 shadow-sm'
                  : 'border-border hover:border-foreground/25'
              )}
            >
              {/* Bespoke Mini Canvas Preview */}
              <div
                className="relative w-full p-2.5 border-b overflow-hidden"
                style={{
                  backgroundColor: preview.bg,
                  borderColor: preview.border,
                  backgroundImage:
                    preset.styleId === 'frosted-aurora'
                      ? `radial-gradient(circle at 15% 15%, color-mix(in oklch, ${preview.primary} 28%, transparent), transparent 60%), radial-gradient(circle at 90% 85%, color-mix(in oklch, ${preview.secondary} 25%, transparent), transparent 55%)`
                      : preset.styleId === 'liquid-glass'
                        ? `radial-gradient(ellipse 80% 60% at 50% 0%, color-mix(in oklch, ${preview.primary} 18%, transparent), transparent 70%)`
                        : undefined,
                }}
                aria-hidden="true"
              >
                <div
                  className={cn(
                    'p-2 space-y-1.5 border transition-transform duration-200 group-hover:-translate-y-0.5',
                    isMaterial ? 'rounded-2xl' : isGlass ? 'rounded-xl' : 'rounded-lg'
                  )}
                  style={{
                    backgroundColor: preview.card,
                    borderColor: isGlass
                      ? isDark
                        ? 'rgba(255,255,255,0.16)'
                        : 'rgba(255,255,255,0.8)'
                      : preview.border,
                    boxShadow: isGlass
                      ? isDark
                        ? 'inset 0 1px 0 rgba(255,255,255,0.18)'
                        : 'inset 0 1px 0 rgba(255,255,255,0.9), 0 4px 12px -6px rgba(15,23,42,0.16)'
                      : undefined,
                  }}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={cn('h-1.5 w-10', isMaterial || isGlass ? 'rounded-full' : 'rounded-xs')}
                      style={{ backgroundColor: isDark ? 'rgba(255,255,255,0.32)' : 'rgba(15,23,42,0.22)' }}
                    />
                    <span
                      className="px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider rounded-full"
                      style={{
                        backgroundColor: `color-mix(in oklch, ${preview.primary} 18%, transparent)`,
                        color: preview.primary,
                      }}
                    >
                      {style.shortName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 pt-0.5">
                    <span
                      className={cn('h-3 flex-1', isMaterial || isGlass ? 'rounded-full' : 'rounded-sm')}
                      style={{ backgroundColor: preview.primary }}
                    />
                    <span
                      className={cn('h-3 w-5', isMaterial || isGlass ? 'rounded-full' : 'rounded-sm')}
                      style={{ backgroundColor: preview.secondary, opacity: 0.8 }}
                    />
                  </div>
                </div>
              </div>

              {/* Label Footer */}
              <div className="p-2.5 bg-card flex items-start justify-between gap-2 flex-1">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground leading-snug truncate">{preset.name}</p>
                  <p className="text-[11px] text-muted-foreground leading-tight mt-0.5 line-clamp-1">{preset.tagline}</p>
                </div>
                {isSelected && (
                  <span className="w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0 mt-0.5">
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
