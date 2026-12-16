'use client';

import React from 'react';
import { Check, Layers } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DESIGN_STYLES, type DesignStyleId } from '@/lib/themes';

function StyleVisualGlyph({ styleId }: { styleId: DesignStyleId }) {
  if (styleId === 'liquid-glass') {
    return (
      <div className="w-10 h-8 rounded-xl border border-foreground/20 bg-gradient-to-b from-white/50 to-white/10 dark:from-white/15 dark:to-white/5 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] flex items-center justify-center shrink-0">
        <div className="w-5 h-2 rounded-full bg-primary/80" />
      </div>
    );
  }
  if (styleId === 'frosted-aurora') {
    return (
      <div className="w-10 h-8 rounded-lg border border-primary/30 bg-gradient-to-br from-primary/20 via-card to-info/20 flex items-center justify-center shrink-0">
        <div className="w-5 h-3 rounded-md border border-white/40 bg-white/35 dark:bg-white/10" />
      </div>
    );
  }
  if (styleId === 'material-expressive') {
    return (
      <div className="w-10 h-8 rounded-2xl bg-surface-high border border-border/50 flex items-center justify-center gap-1 shrink-0">
        <div className="w-3.5 h-3.5 rounded-full bg-primary" />
        <div className="w-2.5 h-2.5 rounded-md bg-accent-foreground/30" />
      </div>
    );
  }
  return (
    <div className="w-10 h-8 rounded-md border border-border bg-card flex items-center justify-center shrink-0">
      <div className="w-5 h-3 rounded-xs border border-foreground/25 bg-muted/50" />
    </div>
  );
}

export function MaterialStyleSelector(params: {
  activeStyle: DesignStyleId;
  onSelectStyle: (style: DesignStyleId) => void;
}) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-primary" />
          <span className="text-xs font-medium text-muted-foreground">Material Design Language</span>
        </div>
        <span className="text-xs font-medium text-foreground">
          {DESIGN_STYLES.find((s) => s.id === params.activeStyle)?.name}
        </span>
      </div>

      <div role="radiogroup" aria-label="Material design style" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {DESIGN_STYLES.map((style) => {
          const isSelected = params.activeStyle === style.id;
          return (
            <button
              key={style.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => params.onSelectStyle(style.id)}
              className={cn(
                'flex items-start gap-3 p-3 rounded-xl border text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.985]',
                isSelected
                  ? 'border-primary bg-primary/8 ring-1 ring-primary/25'
                  : 'border-border bg-muted/25 hover:bg-muted/50 hover:border-foreground/20'
              )}
            >
              <StyleVisualGlyph styleId={style.id} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs font-semibold text-foreground truncate">{style.name}</span>
                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold uppercase tracking-wider bg-muted text-muted-foreground shrink-0">
                      {style.badge}
                    </span>
                  </div>
                  {isSelected && (
                    <span className="w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug mt-1">{style.description}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
