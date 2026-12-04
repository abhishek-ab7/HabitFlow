# Web and Android sync release

Apply the forward migrations in order on a staging database before deploying either updated client. Confirm that no external integration calls the legacy `reconcile_batch_habits_v2` function before removing it. Apply `20261203120000_remove_unused_habit_reconciliation_rpc.sql` first, then `20261203120100_permanent_sync_deletions.sql`. The second migration adds a server revision to core records and records permanent deletions. Allow for a maintenance window on large databases since the migration backfills existing records and builds indexes.

Use two test accounts and an older client alongside the new clients in staging. For a habit, task, and goal, delete it offline and edit the same record on another device. Check both reconnect orders and retry after an app restart. Confirm that the record stays deleted, related records are reconciled, and the other account sees none of the changes. Confirm that archiving still allows a restore. A delete performed by an older Android app that only removed the local row has no recorded deletion intent to recover.

Populate enough core records to cross several pages. Interrupt one page and confirm that retry resumes at the last applied checkpoint. Edit an item during upload and verify that its newer revision stays pending. Force one domain to fail and confirm the client reports that failure without advancing the last fully successful sync time.

If a client rollout fails, pause the rollout and keep the server migration and deletion markers in place. Rolling back deletion markers could allow earlier clients to restore deleted records. Keep local storage intact so pending edits and deletions can retry after a forward fix. Android builds released to existing installations must use the original signing key.
