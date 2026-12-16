import { beforeEach, describe, expect, it } from 'vitest';
import type { LocalDatabaseAdapter } from './database-adapter';
import { SYNC_TABLE_NAMES } from './table-names';

/**
 * Reusable Vitest contract test suite verifying 100% parity across all
 * `LocalDatabaseAdapter` implementations (Memory, Dexie, Expo SQLite).
 */
export function runStorageAdapterParityTests(
  label: string,
  createAdapter: () => LocalDatabaseAdapter | Promise<LocalDatabaseAdapter>
): void {
  describe(`LocalDatabaseAdapter parity (${label})`, () => {
    let db: LocalDatabaseAdapter;

    beforeEach(async () => {
      db = await createAdapter();
      await db.clearAll();
    });

    it('exposes all 27 tables and supports CRUD on every table', async () => {
      expect(SYNC_TABLE_NAMES).toHaveLength(27);

      for (const tableName of SYNC_TABLE_NAMES) {
        const tableByProp = db[tableName];
        const tableByLookup = db.getTable(tableName);
        expect(tableByProp).toBeDefined();
        expect(tableByLookup).toBeDefined();

        const id = `${tableName}-1`;
        await tableByProp.add({ id, userId: 'user-1', label: 'initial' });

        expect(await tableByProp.count()).toBe(1);
        const fetched = await tableByLookup.get(id);
        expect(fetched?.id).toBe(id);
        expect(fetched?.label).toBe('initial');

        const updatedCount = await tableByProp.update(id, { label: 'edited' });
        expect(updatedCount).toBe(1);
        expect((await tableByProp.get(id))?.label).toBe('edited');

        const all = await tableByProp.getAll();
        expect(all).toHaveLength(1);

        await tableByProp.delete(id);
        expect(await tableByProp.get(id)).toBeUndefined();
        expect(await tableByProp.count()).toBe(0);
      }
    });

    it('sets isDirty: true and generationCounter: 1 on create', async () => {
      await db.habits.add({
        id: 'habit-1',
        userId: 'test-user',
        name: 'Exercise Daily',
      });

      const saved = await db.habits.get('habit-1');
      expect(saved).toBeDefined();
      expect(saved?.name).toBe('Exercise Daily');
      expect(saved?.isDirty).toBe(true);
      expect(saved?.generationCounter).toBe(1);
    });

    it('preserves isDirty: false bypass on create (remote pull insert)', async () => {
      await db.habits.add({
        id: 'habit-remote',
        userId: 'test-user',
        name: 'Synced Habit',
        isDirty: false,
        generationCounter: 5,
      });

      const saved = await db.habits.get('habit-remote');
      expect(saved?.isDirty).toBe(false);
      expect(saved?.generationCounter).toBe(5);
    });

    it('clears isDirty without incrementing generationCounter on sync-ack, then increments to 2 on next edit', async () => {
      await db.habits.add({
        id: 'habit-sync',
        userId: 'test-user',
        name: 'Read Books',
      });

      const created = await db.habits.get('habit-sync');
      expect(created?.isDirty).toBe(true);
      expect(created?.generationCounter).toBe(1);

      // Sync-ack bypass
      await db.habits.update('habit-sync', { isDirty: false });
      const acked = await db.habits.get('habit-sync');
      expect(acked?.isDirty).toBe(false);
      expect(acked?.generationCounter).toBe(1);

      // Subsequent local edit
      await db.habits.update('habit-sync', { name: 'Read 30 mins' });
      const updated = await db.habits.get('habit-sync');
      expect(updated?.name).toBe('Read 30 mins');
      expect(updated?.isDirty).toBe(true);
      expect(updated?.generationCounter).toBe(2);

      // Another edit increments to 3
      await db.habits.update('habit-sync', { name: 'Read 45 mins' });
      const updatedAgain = await db.habits.get('habit-sync');
      expect(updatedAgain?.isDirty).toBe(true);
      expect(updatedAgain?.generationCounter).toBe(3);
    });

    it('returns 0 when updating a non-existent record', async () => {
      const updatedCount = await db.habits.update('missing-id', { name: 'Nope' });
      expect(updatedCount).toBe(0);
    });

    it('supports whereEquals, whereCompound, and whereBetween queries', async () => {
      await db.completions.bulkAdd([
        { id: 'c1', userId: 'u1', habitId: 'h1', date: '2026-01-01', completed: true },
        { id: 'c2', userId: 'u1', habitId: 'h1', date: '2026-01-05', completed: true },
        { id: 'c3', userId: 'u1', habitId: 'h2', date: '2026-01-05', completed: true },
        { id: 'c4', userId: 'u2', habitId: 'h1', date: '2026-01-10', completed: true },
      ]);

      const byUser = await db.completions.whereEquals('userId', 'u1');
      expect(byUser.map((r) => r.id).sort()).toEqual(['c1', 'c2', 'c3']);

      const byCompound = await db.completions.whereCompound(
        ['habitId', 'date'],
        ['h1', '2026-01-05']
      );
      expect(byCompound.map((r) => r.id)).toEqual(['c2']);

      const inclusive = await db.completions.whereBetween('date', '2026-01-01', '2026-01-05');
      expect(inclusive.map((r) => r.id).sort()).toEqual(['c1', 'c2', 'c3']);

      const exclusive = await db.completions.whereBetween('date', '2026-01-01', '2026-01-10', {
        includeLower: false,
        includeUpper: false,
      });
      expect(exclusive.map((r) => r.id).sort()).toEqual(['c2', 'c3']);
    });

    it('queries live rows with legacy owners and limits dirty rows to their owner', async () => {
      await db.habits.bulkAdd([
        { id: 'mine', userId: 'u1' },
        { id: 'foreign', userId: 'u2' },
        { id: 'legacy', user_id: 'u1' },
        { id: 'legacy-other', user_id: 'u2' },
        { id: 'unowned' },
        { id: 'clean', userId: 'u1', isDirty: false },
        { id: 'removed', userId: 'u1', deletedAt: '2026-01-01' },
        { id: 'legacy-removed', user_id: 'u1', deleted_at: '2026-01-01' },
      ]);
      expect((await db.habits.getActive('u1')).map((row) => row.id).sort())
        .toEqual(['clean', 'legacy', 'mine']);
      expect((await db.habits.getActive('u1', { includeUnowned: true })).map((row) => row.id).sort())
        .toEqual(['clean', 'legacy', 'mine', 'unowned']);
      expect((await db.habits.getDirty('u1')).map((row) => row.id).sort())
        .toEqual(['mine', 'removed']);
    });

    it('supports bulkPut and bulkDelete with proper sync metadata', async () => {
      await db.tasks.bulkPut([
        { id: 't1', userId: 'u1', title: 'Task 1' },
        { id: 't2', userId: 'u1', title: 'Task 2' },
        { id: 't3', userId: 'u1', title: 'Task 3' },
      ]);

      expect(await db.tasks.count()).toBe(3);
      expect((await db.tasks.get('t1'))?.generationCounter).toBe(1);

      // Upsert existing t1 via bulkPut increments generationCounter
      await db.tasks.bulkPut([
        { id: 't1', userId: 'u1', title: 'Task 1 updated' },
        { id: 't4', userId: 'u1', title: 'Task 4' },
      ]);

      const t1 = await db.tasks.get('t1');
      expect(t1?.title).toBe('Task 1 updated');
      expect(t1?.isDirty).toBe(true);
      expect(t1?.generationCounter).toBe(2);
      expect(await db.tasks.count()).toBe(4);

      await db.tasks.bulkDelete(['t2', 't3']);
      expect(await db.tasks.count()).toBe(2);
      expect(await db.tasks.get('t2')).toBeUndefined();
      expect(await db.tasks.get('t3')).toBeUndefined();
    });

    it('commits multi-table writes in transaction and rolls back on failure', async () => {
      await db.transaction(['goals', 'milestones'], async (tx) => {
        await tx.goals.add({ id: 'g1', userId: 'u1', title: 'Run 10K' });
        await tx.milestones.add({ id: 'm1', userId: 'u1', goalId: 'g1', title: 'Run 5K' });
      });

      expect(await db.goals.count()).toBe(1);
      expect(await db.milestones.count()).toBe(1);

      await expect(
        db.transaction(['goals', 'milestones'], async (tx) => {
          await tx.goals.add({ id: 'g2', userId: 'u1', title: 'Should Rollback' });
          throw new Error('Simulated transaction failure');
        })
      ).rejects.toThrow('Simulated transaction failure');

      expect(await db.goals.get('g2')).toBeUndefined();
      expect(await db.goals.count()).toBe(1);
    });

    it('clears all tables via clearAll', async () => {
      await db.habits.add({ id: 'h1', userId: 'u1', name: 'Meditate' });
      await db.financeTransactions.add({ id: 'tx1', userId: 'u1', amount: 250 });
      await db.fitnessDailyLogs.add({ id: 'fl1', userId: 'u1', date: '2026-01-01', waterMl: 2000 });

      await db.clearAll();

      expect(await db.habits.count()).toBe(0);
      expect(await db.financeTransactions.count()).toBe(0);
      expect(await db.fitnessDailyLogs.count()).toBe(0);
    });
  });
}
