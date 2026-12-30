import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { getControllersRuntime, useFinanceStore, usePlatform } from '@habitflow/controllers';
import { readPendingPayments, resolvePendingPayment, type PendingPayment } from '../../services/sms-capture-bridge';
import { publishReviewCount } from '../../services/life-automation';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card, Button, SectionHeader, Chip } from '../ui';

export function PaymentReview({ owner }: { owner: string }) {
  const { tokens } = useAppTheme();
  const { notifier } = usePlatform();
  const { db, kv } = getControllersRuntime();
  const accounts = useFinanceStore(s => s.accounts);
  const categories = useFinanceStore(s => s.categories);
  const [rows, setRows] = useState<PendingPayment[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    const refresh = () => void readPendingPayments(kv, owner).then(data => {
      if (active) setRows(prev => JSON.stringify(prev) === JSON.stringify(data) ? prev : data);
    }).catch(() => { if (active) notifier.error('Could not load pending payments'); });
    refresh();
    const timer = setInterval(refresh, 10000);
    return () => { active = false; clearInterval(timer); };
  }, [kv, owner, notifier]);
  const [choice, setChoice] = useState<Record<string, string>>({});
  async function resolve(row: PendingPayment, approve: boolean) {
    setBusy(true);
    try {
      await resolvePendingPayment(db, kv, owner, row.id, approve, choice[row.id]);
      setRows(prev => prev.filter(r => r.id !== row.id));
      void publishReviewCount(owner).catch(() => undefined);
    } catch { notifier.error('Could not finish review. Your draft is still available.'); }
    finally { setBusy(false); }
  }
  if (!rows.length) return null;
  return <Card surface="card" domain="finance" style={{ gap: 12 }}>
    <SectionHeader title="Captured payments" subtitle="These drafts do not affect balances until approved." />
    {rows.map(row => {
      const available = accounts.filter(a => !a.archived && !a.deletedAt && a.userId === owner);
      const account = available.find(a => a.id === (choice[row.id] ?? row.accountId));
      return <View key={row.id} style={{ gap: 6 }}>
        <Text style={{ color: tokens.foreground, fontWeight: '700' }}>{row.title} · ₹{row.amount} · {row.type}</Text>
        <Text style={{ color: tokens.mutedForeground }}>{row.date} · {row.reason} · {categories.find(c => c.id === row.categoryId)?.name ?? 'Uncategorized'}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {available.map(a => <Chip key={a.id} label={a.name} selected={account?.id === a.id}
            onPress={() => setChoice(prev => ({ ...prev, [row.id]: a.id }))} />)}
        </View>
        {!available.length && <Text style={{ color: tokens.mutedForeground }}>Add an account in Finance to approve.</Text>}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label={row.reason === 'Possible duplicate' ? 'Save as separate' : 'Approve'} size="sm"
            disabled={busy || !account} onPress={() => void resolve(row, true)} />
          <Button label="Dismiss" size="sm" variant="secondary" disabled={busy} onPress={() => void resolve(row, false)} />
        </View>
      </View>;
    })}
  </Card>;
}
