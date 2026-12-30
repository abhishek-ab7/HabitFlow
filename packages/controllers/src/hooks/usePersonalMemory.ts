import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface Memory {
  id: string;
  body: string;
  state: 'suggested' | 'private' | 'shared';
  habit_id: string | null;
  goal_id: string | null;
  revision: number;
}

type Change = 'save' | 'share' | 'approve' | 'unshare' | 'delete';
export function usePersonalMemory(client: SupabaseClient, owner: string, reviewOnly = false) {
  const [entries, setEntries] = useState<Memory[]>([]);
  const [editing, setEditing] = useState<Memory>();
  const [body, setBody] = useState('');
  const [habit, setHabit] = useState('');
  const [goal, setGoal] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++generation.current;
    try {
      let query = client.from('personal_memories').select('id,body,state,habit_id,goal_id,revision')
        .eq('user_id', owner).order('updated_at', { ascending: false });
      if (reviewOnly) query = query.eq('state', 'suggested');
      const result = await query;
      if (request !== generation.current) return;
      if (result.error) throw result.error;
      setEntries(result.data ?? []);
      setError('');
    } catch {
      if (request === generation.current) setError('Memory unavailable. Check your connection and refresh.');
    }
  }, [client, owner, reviewOnly]);
  useEffect(() => {
    void refresh();
    return () => { generation.current++; };
  }, [refresh]);

  function edit(item?: Memory) {
    setEditing(item);
    setBody(item?.body ?? '');
    setHabit(item?.habit_id ?? '');
    setGoal(item?.goal_id ?? '');
  }

  async function change(action: Change, item = editing) {
    if (saving.current || (action === 'save' && !body.trim())) return;
    saving.current = true;
    setBusy(true);
    generation.current++;
    try {
      const table = client.from('personal_memories');
      const fields = { body: body.trim(), habit_id: habit || null, goal_id: goal || null };
      if (item) {
        if (action === 'share' && item.state !== 'private') return;
        const patch = { ...(action === 'save' ? fields : {}),
          state: action === 'share' ? 'shared' : 'private',
          revision: item.revision + 1, updated_at: new Date().toISOString() };
        const query = action === 'delete' ? table.delete() : table.update(patch);
        const result = await query.eq('user_id', owner).eq('id', item.id).eq('revision', item.revision)
          .select('id').single();
        if (result.error || !result.data) throw Error('Conflict');
      } else if (action === 'save') {
        const { error } = await table.insert({ user_id: owner, state: 'private', ...fields });
        if (error) throw error;
      }
      if (item?.id === editing?.id) edit();
      await refresh();
    } catch {
      setError('Change unconfirmed. Previous sharing may still apply. Refresh before retrying.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return { entries, edit, editing, body, setBody, habit, setHabit, goal, setGoal, busy, error, change, refresh };
}
