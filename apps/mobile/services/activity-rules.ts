import { getIstIsoDate, isHabitPending, matchesActivity, type Habit, type HabitCompletion,
  type FitnessDailyLog, type FitnessProfile, type FinanceTransaction, type WorkoutSession,
  type SupplementInventory, type SupplementLog } from '@habitflow/core';
import type { LocalDatabaseAdapter } from '@habitflow/storage';
import { mutateHabitCompletion, publishExternalMutation } from '@habitflow/controllers';

export async function applyActivityRules(db: LocalDatabaseAdapter, owner: string, day = getIstIsoDate()) {
  const habits = (await db.getTable<Habit>('habits').getActive(owner))
    .filter(h => h.autoTrackRule && h.autoTrackRule !== 'none' && !h.archived);
  if (!habits.length) return;
  const keys = ['userId', 'date'] as const;
  const values = [owner, day];
  const [completions, workouts, logs, profiles, payments, supplements, inventory] = await Promise.all([
    db.getTable<HabitCompletion>('completions').getActive(owner),
    db.getTable<WorkoutSession>('workoutSessions').whereCompound(keys, values),
    db.getTable<FitnessDailyLog>('fitnessDailyLogs').whereCompound(keys, values),
    db.getTable<FitnessProfile>('fitnessProfiles').getActive(owner),
    db.getTable<FinanceTransaction>('financeTransactions').whereCompound(keys, values),
    db.getTable<SupplementLog>('supplementLogs').whereCompound(keys, values),
    db.getTable<SupplementInventory>('supplementInventory').getActive(owner),
  ]);
  const log = logs.find(l => !l.deletedAt);
  const taken = new Set(supplements.filter(s => !s.deletedAt).map(s => s.supplementId));
  const target = log?.lowEnergyMode ? profiles[0]?.lowEnergyStepsTarget ?? 3500 : profiles[0]?.stepsTarget ?? 8000;
  const facts = {
    workout: workouts.some(w => !w.deletedAt && w.durationMinutes > 0),
    steps: log?.steps, stepsTarget: Math.max(500, target), sleepHours: log?.sleepHours,
    spent: payments.some(t => !t.deletedAt && !t.needsReview && t.type === 'expense'),
    supplements: taken.size > 0 && inventory.filter(s => s.isActive).every(s => taken.has(s.id)),
  };
  let changed = false;
  for (const habit of habits) {
    if (!matchesActivity(habit, facts) || !isHabitPending(habit, completions, day)) continue;
    // A persisted row, including an explicit uncheck, takes priority over automation.
    const saved = await mutateHabitCompletion(db, habit.id, day, owner, existing =>
      existing ? null : { completed: true, status: 'completed', skipped: false });
    if (saved) changed = true;
  }
  if (changed) await publishExternalMutation(db, ['completions']);
}
