'use client';

import React, { useState } from 'react';
import { Fingerprint, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useFinanceSecurity } from '@/providers/finance-security-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function FinanceLockGate({ children }: { children: React.ReactNode }) {
  const security = useFinanceSecurity();
  const [pin, setPin] = useState('');
  const [showRecovery, setShowRecovery] = useState(false);
  const [accountPassword, setAccountPassword] = useState('');
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  if (!security.showFinance) {
    return (
      <div className="mx-auto max-w-xl p-8 text-center space-y-2">
        <p className="text-base font-semibold text-foreground">Finance is hidden</p>
        <p className="text-sm text-muted-foreground">
          Existing records are preserved and authorized background tracking continues. Re-enable Finance in Settings whenever you want to view it.
        </p>
      </div>
    );
  }

  if (!security.isHydrated) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center space-y-3">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
          <ShieldCheck className="w-7 h-7" />
        </div>
        <p className="text-sm text-muted-foreground">Checking Finance Vault…</p>
      </div>
    );
  }

  if (security.isTabHidden && security.policy.lockEnabled) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center space-y-3">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
          <Lock className="w-7 h-7" />
        </div>
        <p className="text-sm font-medium text-foreground">Financial details hidden</p>
      </div>
    );
  }

  if (security.canViewDetails) {
    return <>{children}</>;
  }

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) return;
    if (security.unlockWithPin(pin)) {
      setPin('');
    }
  };

  const handleRecoverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError(null);
    const res = await security.recoverWithAccountPassword(accountPassword);
    if (!res.ok) {
      setRecoveryError(res.error || 'Account verification failed.');
    } else {
      setAccountPassword('');
      setShowRecovery(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-lg space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-primary/12 border border-primary/25 text-primary flex items-center justify-center">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-bold text-foreground tracking-tight">Finance Vault Locked</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Verify with biometrics or your Finance PIN to view balances, transactions, cards, and AI insights.
          </p>
        </div>

        {security.authError && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-400 text-center">
            {security.authError}
          </div>
        )}

        {!showRecovery ? (
          <div className="space-y-4">
            {security.policy.biometricsEnabled && security.biometricsAvailable && (
              <Button
                type="button"
                className="w-full h-11 rounded-xl gap-2"
                disabled={security.isAuthenticating}
                onClick={() => void security.unlockWithBiometrics()}
              >
                <Fingerprint className="w-4 h-4" />
                <span>{security.isAuthenticating ? 'Verifying…' : 'Unlock with Biometrics'}</span>
              </Button>
            )}

            {security.policy.pinHash && (
              <form onSubmit={handlePinSubmit} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="finance-pin-unlock" className="text-xs">Finance PIN</Label>
                  <Input
                    id="finance-pin-unlock"
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter 4–6 digit PIN"
                    className="h-11 text-center tracking-[0.35em] font-mono text-base"
                    autoFocus
                  />
                </div>
                <Button
                  type="submit"
                  variant={security.policy.biometricsEnabled ? 'outline' : 'default'}
                  className="w-full h-11 rounded-xl gap-2"
                  disabled={pin.length < 4}
                >
                  <KeyRound className="w-4 h-4" />
                  <span>Unlock with PIN</span>
                </Button>
              </form>
            )}

            <button
              type="button"
              onClick={() => setShowRecovery(true)}
              className="w-full text-center text-xs text-muted-foreground hover:text-foreground underline pt-1"
            >
              Forgot PIN? Recover with account password
            </button>
          </div>
        ) : (
          <form onSubmit={handleRecoverSubmit} className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Verify your HabitFlow account password to reset your local Finance lock on this browser.
            </p>
            {recoveryError && (
              <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{recoveryError}</p>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="finance-recovery-pwd" className="text-xs">Account Password</Label>
              <Input
                id="finance-recovery-pwd"
                type="password"
                value={accountPassword}
                onChange={(e) => setAccountPassword(e.target.value)}
                placeholder="Enter your HabitFlow password"
                className="h-11"
                required
              />
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1 h-10 rounded-xl"
                onClick={() => setShowRecovery(false)}
              >
                Back
              </Button>
              <Button
                type="submit"
                className="flex-1 h-10 rounded-xl"
                disabled={security.isAuthenticating || !accountPassword}
              >
                {security.isAuthenticating ? 'Verifying…' : 'Verify & Unlock'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
