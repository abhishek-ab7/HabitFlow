'use client';

import React from 'react';
import { ArrowRight, Landmark } from 'lucide-react';
import type { FinanceAccount } from '@/lib/types';
import { CategoryIcon } from '../CategoryIcon';
import { FinanceCard } from '../shared/FinanceCard';
import { FinanceAmount } from '../shared/FinancePrivacyContext';

interface TopAccountsCardProps {
  accounts: FinanceAccount[];
  cardOutstandingMap: Map<string, number>;
  onViewAllAccounts: () => void;
}

const ACCOUNT_TYPE_LABELS: Record<FinanceAccount['type'], string> = {
  upi: 'UPI',
  bank: 'Bank',
  cash: 'Cash',
  wallet: 'Wallet',
  investment: 'Investment',
  credit_card: 'Credit Card',
};

export function TopAccountsCard({
  accounts,
  cardOutstandingMap,
  onViewAllAccounts,
}: TopAccountsCardProps) {
  const visibleAccounts = accounts.slice(0, 5);

  return (
    <FinanceCard
      title="Accounts"
      className="flex-1"
      subtitle={accounts.length > 0 ? `${accounts.length} active` : undefined}
      action={
        <button
          type="button"
          onClick={onViewAllAccounts}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <span>View all</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      }
      bodyClassName="flex flex-col justify-between"
    >
      {visibleAccounts.length === 0 ? (
        <div className="h-full flex flex-col items-center justify-center text-center py-8 gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-muted/70 flex items-center justify-center text-muted-foreground">
            <Landmark className="w-4 h-4" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">No accounts added yet</p>
            <p className="text-xs text-muted-foreground">Add your bank, UPI, or card to track balances.</p>
          </div>
          <button
            type="button"
            onClick={onViewAllAccounts}
            className="text-xs font-semibold text-primary hover:underline"
          >
            Add account →
          </button>
        </div>
      ) : (
        <div className="divide-y divide-border/60 -mx-2">
          {visibleAccounts.map((acc) => {
            const isCard = acc.type === 'credit_card';
            const cardDue = isCard ? (cardOutstandingMap.get(acc.id) ?? Math.max(0, -acc.balance)) : 0;
            const displayAmount = isCard ? cardDue : acc.balance;

            return (
              <button
                key={acc.id}
                type="button"
                onClick={onViewAllAccounts}
                className="w-full px-2 py-2.5 flex items-center justify-between gap-3 rounded-lg hover:bg-muted/40 transition-colors text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${acc.color}16`, color: acc.color }}
                  >
                    <CategoryIcon name={acc.icon} className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-medium text-foreground truncate">{acc.name}</span>
                      {acc.isDefault && (
                        <span
                          title="Default account"
                          className="w-1.5 h-1.5 rounded-full bg-primary shrink-0"
                        />
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground block">
                      {ACCOUNT_TYPE_LABELS[acc.type]}
                      {isCard && cardDue > 0 ? ' · due' : ''}
                    </span>
                  </div>
                </div>

                <FinanceAmount
                  value={displayAmount}
                  className={`text-sm font-semibold shrink-0 ${
                    isCard && cardDue > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-foreground'
                  }`}
                />
              </button>
            );
          })}
        </div>
      )}
    </FinanceCard>
  );
}
