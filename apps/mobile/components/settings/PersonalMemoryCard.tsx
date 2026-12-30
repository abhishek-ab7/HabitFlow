import React from 'react';
import { Alert, Text, TextInput, View } from 'react-native';
import { useGoalStore, useHabitStore } from '@habitflow/controllers';
import { usePersonalMemory } from '@habitflow/controllers/memory';
import { getMobileSupabaseClient } from '../../adapters';
import { Card, Chip, Button, SectionHeader } from '../ui';
import { useAppTheme } from '../../theme/ThemeProvider';

export function PersonalMemoryCard({ owner, reviewOnly = false }: { owner: string; reviewOnly?: boolean }) {
  const { tokens } = useAppTheme();
  const m = usePersonalMemory(getMobileSupabaseClient(), owner, reviewOnly);
  const habits = useHabitStore(s => s.habits);
  const goals = useGoalStore(s => s.goals);
  const wrap = { flexDirection: 'row', flexWrap: 'wrap', gap: 6 } as const;
  if (reviewOnly && !m.entries.length) return null;
  return <Card surface="card" style={{ gap: 12 }}>
    <SectionHeader title={reviewOnly ? 'Suggested memories' : 'Personal memory'}
      subtitle="Private by default. Sharing allows connected MCP apps to read an entry. Changes require a connection." />
    {!reviewOnly && <>
      <TextInput multiline maxLength={500} value={m.body} onChangeText={m.setBody}
        placeholder="What should HabitFlow remember?" placeholderTextColor={tokens.mutedForeground}
        style={{ padding: 12, borderWidth: 1, borderColor: tokens.border, borderRadius: 12, color: tokens.foreground }} />
      {!!m.body.trim() && <>
        <Text style={{ color: tokens.mutedForeground }}>Optional links</Text>
        <View style={wrap}>
          {habits.filter(h => !h.archived).map(h => <Chip key={h.id} label={h.name}
            selected={m.habit === h.id} onPress={() => m.setHabit(m.habit === h.id ? '' : h.id)} />)}
          {goals.filter(g => !g.archived).map(g => <Chip key={g.id} label={g.title}
            selected={m.goal === g.id} onPress={() => m.setGoal(m.goal === g.id ? '' : g.id)} />)}
        </View>
      </>}
      <View style={wrap}>
        <Button size="sm" label="Save privately" disabled={m.busy || !m.body.trim()} onPress={() => void m.change('save')} />
        {m.editing && <Button label="Cancel" variant="secondary" size="sm" onPress={() => m.edit()} />}
        <Button label="Refresh" variant="secondary" size="sm" disabled={m.busy} onPress={() => void m.refresh()} />
      </View>
    </>}
    {!!m.error && <Text style={{ color: tokens.destructive }}>{m.error}</Text>}
    {m.entries.map(e => <View key={e.id} style={{ gap: 6, borderTopWidth: 1, borderColor: tokens.border, paddingTop: 10 }}>
      <Text style={{ color: tokens.mutedForeground }}>{[e.state, habits.find(h => h.id === e.habit_id)?.name,
        goals.find(g => g.id === e.goal_id)?.title].filter(Boolean).join(' · ')}</Text>
      <Text style={{ color: tokens.foreground }}>{e.body}</Text>
      <View style={wrap}>
        {e.state === 'suggested' ? <Button label="Approve privately" size="sm" disabled={m.busy} onPress={() => void m.change('approve', e)} />
          : <Button label={e.state === 'shared' ? 'Stop sharing' : 'Share with MCP'} size="sm" disabled={m.busy}
              onPress={() => void m.change(e.state === 'shared' ? 'unshare' : 'share', e)} />}
        {!reviewOnly && <Button label="Edit" variant="secondary" size="sm" disabled={m.busy} onPress={() => m.edit(e)} />}
        <Button label="Delete" size="sm" variant="secondary" disabled={m.busy} onPress={() => Alert.alert('Delete memory?', e.body, [
          { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => void m.change('delete', e) },
        ])} />
      </View>
    </View>)}
  </Card>;
}
