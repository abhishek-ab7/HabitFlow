'use client';

import React, { useEffect, useId, useRef } from 'react';
import { Button } from '@/components/ui/button';

export interface GymConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  cancelLabel: string;
  confirmLabel: string;
  confirmVariant?: 'default' | 'destructive';
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Native modal `<dialog>` confirmation component.
 * Uses `showModal()` in browsers (providing inert page, top layer, Esc handling,
 * and automatic focus return) with graceful fallback for jsdom tests.
 */
export function GymConfirmDialog({
  open,
  title,
  description,
  cancelLabel,
  confirmLabel,
  confirmVariant = 'default',
  onCancel,
  onConfirm,
}: GymConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
      // Focus the safe action first on destructive confirmations.
      if (confirmVariant === 'destructive') {
        cancelBtnRef.current?.focus();
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [open, confirmVariant]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      className="fixed inset-0 m-auto max-w-md w-[calc(100%-2rem)] rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-xl backdrop:bg-black/50 backdrop:overflow-hidden backdrop:overscroll-contain overscroll-contain"
    >
      <div className="space-y-3">
        <h1 id={titleId} className="text-base font-semibold text-foreground">
          {title}
        </h1>
        <p id={descId} className="text-sm text-muted-foreground leading-relaxed">
          {description}
        </p>
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <Button
            ref={cancelBtnRef}
            type="button"
            variant="outline"
            onClick={onCancel}
            autoFocus={confirmVariant === 'destructive'}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={confirmVariant === 'destructive' ? 'destructive' : 'default'}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
