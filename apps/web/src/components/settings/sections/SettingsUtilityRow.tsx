'use client';

import React from 'react';
import { Download, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function SettingsUtilityRow(params: {
  showDevTools: boolean;
  isForceSyncing: boolean;
  onForcePush: () => void;
  onForcePull: () => void;
  onOpenClearDialog: () => void;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {params.showDevTools && (
        <section className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 flex flex-col justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground tracking-tight">Developer Sync</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Manual cloud override actions</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="sm" onClick={params.onForcePush} disabled={params.isForceSyncing} className="h-9 px-2.5 text-xs gap-1.5 whitespace-nowrap" title="Overwrite Cloud Data">
              <Upload className="h-3.5 w-3.5 shrink-0" /> <span>Push</span>
            </Button>
            <Button variant="outline" size="sm" onClick={params.onForcePull} disabled={params.isForceSyncing} className="h-9 px-2.5 text-xs gap-1.5 whitespace-nowrap" title="Overwrite Local Data">
              <Download className="h-3.5 w-3.5 shrink-0" /> <span>Pull</span>
            </Button>
          </div>
        </section>
      )}

      <section className={cn('rounded-2xl border border-destructive/25 bg-destructive/5 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4', params.showDevTools ? 'lg:col-span-7' : 'lg:col-span-12')}>
        <div className="flex items-start gap-3 min-w-0">
          <div className="p-2 rounded-lg bg-destructive/15 text-destructive shrink-0"><Trash2 className="h-4 w-4" /></div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground tracking-tight">Danger Zone</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Permanently clear local habits, goals, and synced workspace data.</p>
          </div>
        </div>
        <Button variant="destructive" size="sm" onClick={params.onOpenClearDialog} className="h-9 px-4 text-xs font-medium whitespace-nowrap shrink-0">
          Reset All
        </Button>
      </section>
    </div>
  );
}
