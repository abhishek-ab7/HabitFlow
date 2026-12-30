import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { WorkoutSession } from '@habitflow/core';
import { getControllersRuntime, useFitnessStore, usePlatform } from '@habitflow/controllers';
import { reviewWorkout, workoutQueue } from '../../services/health-connect';
import { publishReviewCount } from '../../services/life-automation';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card, Button, SectionHeader } from '../ui';

export function WorkoutReview({ owner }: { owner: string }) {
  const { db, kv } = getControllersRuntime();
  const { tokens } = useAppTheme();
  const { notifier } = usePlatform();
  const [items, setItems] = useState<WorkoutSession[]>([]);
  const [busy, setBusy] = useState(false);
  const workouts = useFitnessStore(s => s.workoutSessions);
  useEffect(() => {
    let active = true;
    void workoutQueue(kv, owner).then(q => { if (active) setItems(q.pending); })
      .catch(() => notifier.error('Could not read workouts for review'));
    return () => { active = false; };
  }, [owner, kv, notifier, workouts]);
  async function resolve(id: string, separate: boolean) {
    setBusy(true);
    try {
      await reviewWorkout(db, kv, owner, id, separate);
      void publishReviewCount(owner).catch(() => undefined);
      await useFitnessStore.getState().loadFitness();
      setItems(previous => previous.filter(w => w.id !== id));
    } catch { notifier.error('Could not review workout. Please retry.'); }
    finally { setBusy(false); }
  }
  if (!items.length) return null;
  return <Card surface="card" style={{ gap: 10 }}>
    <SectionHeader title="Possible duplicate workouts" subtitle="Health Connect found sessions similar to your logs." />
    {items.map(w => <View key={w.id} style={{ gap: 8 }}>
      <Text style={{ color: tokens.foreground }}>{w.title} · {w.date} · {w.durationMinutes} min</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button size="sm" label="Already logged" disabled={busy} onPress={() => void resolve(w.id, false)} />
        <Button size="sm" variant="secondary" label="Separate workout" disabled={busy} onPress={() => void resolve(w.id, true)} />
      </View>
    </View>)}
  </Card>;
}
