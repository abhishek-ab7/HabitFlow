'use client';

import { usePersonalMemory } from '@habitflow/controllers/memory';
import { getSupabaseClient } from '@/lib/supabase/client';
import { useHabitStore } from '@/lib/stores/habit-store';
import { useGoalStore } from '@/lib/stores/goal-store';
import { Button } from '@/components/ui/button';

export function MemoryCard({ owner }: { owner: string }) {
  const m = usePersonalMemory(getSupabaseClient(), owner);
  const habits = useHabitStore(s => s.habits);
  const goals = useGoalStore(s => s.goals);
  const input = 'rounded-lg border border-border bg-background p-2 text-sm min-w-0';
  return <section className="surface-card p-5 space-y-3">
    <h2 className="font-semibold">Personal memory</h2>
    <p className="text-sm text-muted-foreground">Private entries stay in your account. Shared entries are readable by connected MCP apps. Editing saves a private copy in place. Changes require a connection.</p>
    <textarea className={input + ' w-full'} maxLength={500} value={m.body} onChange={e => m.setBody(e.target.value)}
      aria-label="Memory" placeholder="What should HabitFlow remember?" />
    <div className="flex flex-wrap gap-2">
      <select className={input} aria-label="Linked habit" value={m.habit} onChange={e => m.setHabit(e.target.value)}>
        <option value="">No linked habit</option>
        {habits.filter(h => !h.archived).map(h => <option key={h.id} value={h.id}>{h.name}</option>)}
      </select>
      <select className={input} aria-label="Linked goal" value={m.goal} onChange={e => m.setGoal(e.target.value)}>
        <option value="">No linked goal</option>
        {goals.filter(g => !g.archived).map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
      </select>
      <Button size="sm" disabled={m.busy || !m.body.trim()} onClick={() => void m.change('save')}>Save privately</Button>
      {m.editing && <Button variant="outline" size="sm" onClick={() => m.edit()}>Cancel</Button>}
      <Button variant="outline" size="sm" disabled={m.busy} onClick={() => void m.refresh()}>Refresh</Button>
    </div>
    {m.error && <p role="alert" className="text-sm text-destructive">{m.error}</p>}
    {m.entries.map(e => <article key={e.id} className="space-y-2 border-t border-border pt-3">
      <p className="text-xs text-muted-foreground">{[e.state, habits.find(h => h.id === e.habit_id)?.name,
        goals.find(g => g.id === e.goal_id)?.title].filter(Boolean).join(' · ')}</p>
      <p className="text-sm break-words">{e.body}</p>
      <div className="flex flex-wrap gap-2">
        {e.state === 'suggested' ? <Button size="sm" disabled={m.busy} onClick={() => void m.change('approve', e)}>Approve privately</Button> :
          <Button size="sm" disabled={m.busy} onClick={() => void m.change(e.state === 'shared' ? 'unshare' : 'share', e)}>
            {e.state === 'shared' ? 'Stop sharing' : 'Share with MCP'}
          </Button>}
        <Button size="sm" variant="outline" disabled={m.busy} onClick={() => m.edit(e)}>Edit</Button>
        <Button size="sm" variant="outline" disabled={m.busy} onClick={() => {
          if (window.confirm('Delete this memory?')) void m.change('delete', e);
        }}>Delete</Button>
      </div>
    </article>)}
  </section>;
}
