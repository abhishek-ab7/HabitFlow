'use client';

import React, { useState } from 'react';
import { Fingerprint, KeyRound, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { FINANCE_LOCK_TIMEOUT_OPTIONS } from '@habitflow/core';
import { useFinanceSecurity } from '@/providers/finance-security-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

function PrivacySwitch({
  checked,
  ariaLabel,
  onCheckedChange,
}: {
  checked: boolean;
  ariaLabel: string;
  onCheckedChange: (next: boolean) => void;
}) {
  return (
    <Button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      variant={checked ? 'default' : 'outline'}
      size="sm"
      onClick={() => onCheckedChange(!checked)}
      className="h-7 px-3 text-xs font-medium shrink-0 rounded-lg"
    >
      {checked ? 'On' : 'Off'}
    </Button>
  );
}

function formatTimeoutLabel(seconds: number): string {
  if (seconds === 0) return 'Immediately';
  if (seconds === 30) return '30s';
  return `${seconds / 60} min`;
}

export function FinancePrivacyCard() {
  const security = useFinanceSecurity();
  const { policy } = security;
  const [pinDraft, setPinDraft] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [editingPin, setEditingPin] = useState(false);

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinDraft !== pinConfirm) {
      toast.error('PIN entries do not match.');
      return;
    }
    const res = security.setFinancePin(pinDraft);
    if (!res.ok) {
      toast.error(res.error || 'Enter a 4 to 6 digit PIN.');
      return;
    }
    toast.success('Finance PIN saved and Vault lock enabled');
    setPinDraft('');
    setPinConfirm('');
    setEditingPin(false);
  };

  const handleEnableBiometrics = async () => {
    const res = await security.registerWebBiometrics();
    if (res.ok) toast.success('Browser biometric unlock enabled');
    else toast.error(res.error || 'Could not enable biometrics');
  };

  return (
    <section data-surface="card" data-domain="finance" className="surface-card p-5 space-y-5">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground tracking-tight">
              Finance Privacy &amp; Vault Lock
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Biometrics, local Finance PIN, auto-lock, and AI permissions
            </p>
          </div>
        </div>
        {policy.lockEnabled && (
          <Button type="button" variant="outline" size="sm" onClick={security.lockNow} className="gap-1.5 text-xs">
            <Lock className="w-3.5 h-3.5" />
            Lock Now
          </Button>
        )}
      </div>

      {/* Authentication methods */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-foreground">Require Finance Vault Lock</p>
            <p className="text-xs text-muted-foreground">
              Hides balances, transactions, and AI analysis independently from HabitFlow login.
            </p>
          </div>
          <PrivacySwitch
            checked={policy.lockEnabled}
            ariaLabel="Require Finance Vault Lock"
            onCheckedChange={(checked) => {
              if (checked && !policy.pinHash && !policy.biometricsEnabled) {
                setEditingPin(true);
                toast.info('Set a Finance PIN or enable biometrics first.');
                return;
              }
              security.updatePolicy({ lockEnabled: checked });
            }}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setEditingPin((v) => !v)}
            className="gap-1.5 text-xs rounded-xl"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{policy.pinHash ? 'Change Finance PIN' : 'Set Finance PIN'}</span>
          </Button>
          {policy.pinHash && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                security.clearFinancePin();
                toast.success('Finance PIN removed');
              }}
              className="text-xs text-muted-foreground hover:text-rose-500 rounded-xl"
            >
              Remove PIN
            </Button>
          )}
          {security.biometricsAvailable && (
            <Button
              type="button"
              variant={policy.biometricsEnabled ? 'secondary' : 'outline'}
              size="sm"
              disabled={security.isAuthenticating}
              onClick={() => void handleEnableBiometrics()}
              className="gap-1.5 text-xs rounded-xl"
            >
              <Fingerprint className="w-3.5 h-3.5" />
              <span>{policy.biometricsEnabled ? 'Biometrics Enabled' : 'Enable Device Biometrics'}</span>
            </Button>
          )}
        </div>

        {editingPin && (
          <form onSubmit={handleSavePin} className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Input
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="New 4–6 digit PIN"
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ''))}
                className="h-9 font-mono"
                required
              />
              <Input
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="Confirm PIN"
                value={pinConfirm}
                onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, ''))}
                className="h-9 font-mono"
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditingPin(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={pinDraft.length < 4}>
                Save PIN
              </Button>
            </div>
          </form>
        )}
      </div>

      {/* Auto-lock & customizable visibility while locked */}
      {policy.lockEnabled && (
        <div className="space-y-4 pt-3 border-t border-border/60">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">Auto-lock after switching tabs or windows</p>
            <p className="text-[11px] text-muted-foreground">
              Sensitive details hide immediately when switching tabs; authentication is required again after this grace period.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {FINANCE_LOCK_TIMEOUT_OPTIONS.map((seconds) => (
                <Button
                  key={seconds}
                  type="button"
                  size="sm"
                  variant={policy.lockTimeoutSeconds === seconds ? 'default' : 'outline'}
                  className="h-7 px-2.5 text-xs rounded-lg"
                  onClick={() => security.updatePolicy({ lockTimeoutSeconds: seconds })}
                >
                  {formatTimeoutLabel(seconds)}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-foreground">
              Visible while locked (Balanced defaults keep amounts hidden)
            </p>
            {(
              [
                ['showHomeSummary', 'Dashboard Safe-to-Spend total'],
                ['showBudgetProgress', 'Budget progress bars'],
                ['showNotificationAmounts', 'Notification amounts'],
                ['allowQuickExpenseWhileLocked', 'Allow quick expense logging while locked'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">{label}</span>
                <PrivacySwitch
                  checked={policy[key]}
                  ariaLabel={label}
                  onCheckedChange={(checked) => security.updatePolicy({ [key]: checked })}
                />
              </div>
            ))}
            <p className="text-[11px] text-muted-foreground">
              Transaction history, account balances, edits/deletions, and AI financial analysis always remain locked.
            </p>
          </div>
        </div>
      )}

      {/* Explicit AI Personalization Opt-In */}
      <div className="pt-3 border-t border-border/60 flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-sm font-medium text-foreground flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            Personalized Financial AI
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Allow AI to analyze transactions, spending patterns, investments, and goals while Finance is unlocked. Account numbers, UPI IDs, raw bank SMS, and credentials are always excluded.
          </p>
        </div>
        <PrivacySwitch
          checked={policy.aiFinanceOptIn}
          ariaLabel="Personalized Financial AI"
          onCheckedChange={(checked) => {
            security.updatePolicy({ aiFinanceOptIn: checked });
            toast.success(checked ? 'Personalized Financial AI enabled' : 'Personalized Financial AI disabled');
          }}
        />
      </div>
    </section>
  );
}
