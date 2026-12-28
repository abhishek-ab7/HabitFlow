'use client';

import React, { useMemo, useState } from 'react';
import { CheckCircle2, Plus, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { suggestRulesFromCorrections } from '@habitflow/core';
import { useFinanceStore, formatINR } from '@/lib/stores/finance-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

export function SmartRulesSection() {
  const transactions = useFinanceStore((s) => s.transactions);
  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const rules = useFinanceStore((s) => s.categorizationRules);
  const addRule = useFinanceStore((s) => s.addCategorizationRule);
  const updateRule = useFinanceStore((s) => s.updateCategorizationRule);
  const deleteRule = useFinanceStore((s) => s.deleteCategorizationRule);

  const [merchantPattern, setMerchantPattern] = useState('');
  const [cleanName, setCleanName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [maxAutoAmount, setMaxAutoAmount] = useState('2000');

  const activeRules = useMemo(
    () => rules.filter((r) => !r.deletedAt),
    [rules]
  );

  const suggestedRules = useMemo(() => {
    const corrections = transactions
      .filter((t) => !t.deletedAt && t.type === 'expense' && !t.needsReview && (t.rawMerchant || t.merchantName || t.title))
      .map((t) => ({
        rawMerchant: t.rawMerchant || t.merchantName || t.title,
        cleanMerchantName: t.merchantName || t.title,
        categoryId: t.categoryId,
        accountId: t.accountId,
        amount: t.amount,
        date: t.date,
      }));
    return suggestRulesFromCorrections({
      corrections,
      existingRules: activeRules,
      minOccurrences: 2,
    }).slice(0, 4);
  }, [transactions, activeRules]);

  const categoryNameById = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const handleApproveSuggestion = async (suggestion: (typeof suggestedRules)[number]) => {
    await addRule({
      matchPattern: suggestion.matchPattern,
      cleanMerchantName: suggestion.cleanMerchantName,
      categoryId: suggestion.categoryId,
      accountId: suggestion.accountId,
      autoApprove: true,
      maxAutoAmount: suggestion.suggestedMaxAutoAmount,
      trustedMerchant: true,
      approvedAt: new Date().toISOString(),
      isActive: true,
    });
    toast.success(`Approved auto-record rule for ${suggestion.cleanMerchantName}`);
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const pat = merchantPattern.trim();
    const cat = categoryId || categories.find((c) => !c.deletedAt && c.type !== 'income')?.id || '';
    if (!pat || !cat) {
      toast.error('Enter a merchant keyword and category');
      return;
    }
    const maxAmt = Number.parseFloat(maxAutoAmount);
    await addRule({
      matchPattern: pat,
      cleanMerchantName: cleanName.trim() || pat,
      categoryId: cat,
      accountId: accounts.find((a) => a.isDefault && !a.archived)?.id,
      autoApprove: true,
      maxAutoAmount: Number.isFinite(maxAmt) && maxAmt > 0 ? maxAmt : undefined,
      trustedMerchant: true,
      approvedAt: new Date().toISOString(),
      isActive: true,
    });
    setMerchantPattern('');
    setCleanName('');
    toast.success('Smart auto-record rule saved');
  };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-foreground flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-primary" />
          Smart Auto-Record Rules
        </h2>
        <p className="text-xs text-muted-foreground">
          Approved rules automatically record trusted SMS/UPI/AI transactions up to your amount cap; unfamiliar or over-limit entries go to your private review queue.
        </p>
      </div>

      {suggestedRules.length > 0 && (
        <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 space-y-2.5">
          <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            Suggested rules from your past transactions
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {suggestedRules.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-border bg-card p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground truncate">{s.cleanMerchantName}</p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {categoryNameById.get(s.categoryId) || 'Category'} · Cap {formatINR(s.suggestedMaxAutoAmount)} · Seen {s.correctionCount}×
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleApproveSuggestion(s)}
                  className="h-7 px-2.5 text-xs shrink-0 gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Approve
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleCreateRule} className="rounded-2xl border border-border bg-card p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
        <div>
          <label className="text-[11px] text-muted-foreground block mb-1">Merchant keyword</label>
          <Input
            value={merchantPattern}
            onChange={(e) => setMerchantPattern(e.target.value)}
            placeholder="e.g. D-Mart, Uber"
            className="h-9 text-xs"
            required
          />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground block mb-1">Category</label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full h-9 px-2.5 text-xs rounded-lg border border-input bg-background"
          >
            <option value="">Select category…</option>
            {categories
              .filter((c) => !c.deletedAt && !c.archived)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground block mb-1">Max auto amount (₹)</label>
          <Input
            type="number"
            min="1"
            value={maxAutoAmount}
            onChange={(e) => setMaxAutoAmount(e.target.value)}
            className="h-9 text-xs font-mono"
          />
        </div>
        <Button type="submit" size="sm" className="h-9 gap-1 text-xs rounded-xl">
          <Plus className="w-3.5 h-3.5" />
          Approve Rule
        </Button>
      </form>

      {activeRules.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {activeRules.map((rule) => (
            <div
              key={rule.id}
              className="rounded-xl border border-border bg-card p-3 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground truncate">
                  {rule.cleanMerchantName}
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  Matches &ldquo;{rule.matchPattern}&rdquo; · {categoryNameById.get(rule.categoryId) || 'Category'}
                  {rule.maxAutoAmount ? ` · Max ${formatINR(rule.maxAutoAmount)}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(rule.autoApprove && rule.approvedAt)}
                  aria-label={`Auto-record ${rule.cleanMerchantName}`}
                  size="sm"
                  variant={rule.autoApprove && rule.approvedAt ? 'default' : 'outline'}
                  className="h-7 px-2.5 text-xs rounded-lg"
                  onClick={() => {
                    const next = !(rule.autoApprove && rule.approvedAt);
                    void updateRule(rule.id, {
                      autoApprove: next,
                      approvedAt: next ? new Date().toISOString() : null,
                    });
                  }}
                >
                  {rule.autoApprove && rule.approvedAt ? 'Auto' : 'Paused'}
                </Button>
                <button
                  type="button"
                  onClick={() => void deleteRule(rule.id)}
                  aria-label={`Delete rule ${rule.cleanMerchantName}`}
                  className="text-muted-foreground hover:text-rose-500 p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
