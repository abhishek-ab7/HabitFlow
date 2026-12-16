import { FINANCE_TABLE_NAMES } from '@habitflow/storage';
import { acknowledgePush } from './acknowledge';
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { LocalDatabaseAdapter, SyncTableName } from '@habitflow/storage';
import {
  isMissingRelationError,
  isRemoteTableMissing,
  markRemoteTableMissing,
  shouldApplyRemoteRecord,
  upsertRowsWithColumnFallback,
} from '../column-fallback';
import {
  type ISynchronizer,
  type SupabaseClientLike,
  type SyncDomainResult,
  type SyncLogger,
  noopSyncLogger,
} from '../types';
import {
  type FinanceEntitySpec,
  buildFinanceSpecs,
  resolveAccountConflict,
  resolveCategoryConflict,
} from './finance-specs';

export { resolveCategoryConflict, resolveAccountConflict };

export interface FinanceSyncDeps {
  db: LocalDatabaseAdapter;
  supabase: SupabaseClientLike;
  logger?: SyncLogger;
}

interface FinanceStepResult {
  pushed: number;
  pulled: number;
  hasError: boolean;
}



async function syncEntity(
  deps: FinanceSyncDeps,
  userId: string,
  spec: FinanceEntitySpec
): Promise<FinanceStepResult> {
  const logger = deps.logger ?? noopSyncLogger;
  if (spec.trackMissingTable && isRemoteTableMissing(spec.remoteTable)) {
    return { pushed: 0, pulled: 0, hasError: false };
  }

  const table = deps.db.getTable(spec.localTable);
  let pushed = 0;
  let pulled = 0;
  let hasError = false;

  try {
    const dirtyItems = await table.getDirty(userId, true);

    for (const item of dirtyItems) {
      if (spec.trackMissingTable && isRemoteTableMissing(spec.remoteTable)) break;

      if (spec.deleteOnTombstone && item.deletedAt) {
        const { error } = await (deps.supabase.from(spec.remoteTable) as any)
          .delete()
          .eq('id', item.id)
          .eq('user_id', userId);

        if (!error) {
          await acknowledgePush(deps.db, spec.localTable, [item], true);
          pushed++;
        } else if (spec.trackMissingTable && isMissingRelationError(error)) {
          markRemoteTableMissing(spec.remoteTable, logger);
          break;
        } else {
          logger.error(`[FinanceSyncEngine] ${spec.label} remote delete failed:`, error);
          hasError = true;
        }
        continue;
      }

      const payload = spec.toRemote(item, userId);
      let { error } = await upsertRowsWithColumnFallback(deps.supabase, spec.remoteTable, payload, {
        onConflict: spec.onConflict,
        logger,
      });
      if (error && spec.retryUpsert) {
        error = (await spec.retryUpsert(deps.supabase, payload, item, error)).error;
      }
      if (!error && spec.onAfterUpsertSuccess) {
        error = (await spec.onAfterUpsertSuccess(deps.supabase, payload, item)).error;
      }

      if (!error) {
        await acknowledgePush(deps.db, spec.localTable, [item]);
        pushed++;
      } else if (spec.trackMissingTable && isMissingRelationError(error)) {
        markRemoteTableMissing(spec.remoteTable, logger);
        break;
      } else {
        logger.error(`[FinanceSyncEngine] ${spec.label} upsert failed:`, error);
        hasError = true;
      }
    }

    if (!(spec.trackMissingTable && isRemoteTableMissing(spec.remoteTable))) {
      const { data, error } = await (deps.supabase.from(spec.remoteTable) as any)
        .select('*')
        .eq('user_id', userId);

      if (error) {
        if (spec.trackMissingTable && isMissingRelationError(error)) {
          markRemoteTableMissing(spec.remoteTable, logger);
        } else if (spec.reportPullError) {
          logger.error(`[FinanceSyncEngine] ${spec.label} pull failed:`, error);
          hasError = true;
        }
      } else if (Array.isArray(data)) {
        for (const remote of data) {
          let local = await table.get(remote.id);
          if (!local && spec.resolveLocalConflict) {
            local = await spec.resolveLocalConflict(deps.db, remote, userId);
          }
          if (!shouldApplyRemoteRecord(local as any, remote)) continue;
          await table.put(spec.toLocal(remote, local));
          pulled++;
        }
      }
    }

    return { pushed, pulled, hasError };
  } catch (err) {
    if (spec.catchUnexpectedError) {
      logger.error(`[FinanceSyncEngine] ${spec.label} unexpected error:`, err);
      return { pushed, pulled, hasError: true };
    }
    logger.error(`[FinanceSyncEngine] ${spec.label} sync failed:`, err);
    return { pushed, pulled, hasError: true };
  }
}

export class FinanceSyncEngine implements ISynchronizer {
  public readonly domainName = 'Finance';
  private readonly deps: FinanceSyncDeps;
  private readonly logger: SyncLogger;

  constructor(deps: FinanceSyncDeps) {
    this.deps = deps;
    this.logger = deps.logger ?? noopSyncLogger;
  }

  public async migrateOrphanedRecords(userId: string, tables = FINANCE_TABLE_NAMES): Promise<number> {
    if (!userId || userId === 'local-demo-user') return 0;
    const now = new Date().toISOString();
    const counts = await Promise.all(
      tables.map(async (tableName) => {
        const table = this.deps.db.getTable(tableName);
        const stranded = await table.whereEquals('userId', 'local-demo-user');
        if (stranded.length === 0) return 0;
        await this.deps.db.transaction([tableName], async (tx) => {
          const table = tx.getTable(tableName);
          await Promise.all(
            stranded.map((item) =>
              table.update(item.id, {
                userId,
                isDirty: true,
                generationCounter: (Number(item.generationCounter) || 1) + 1,
                updatedAt: now,
              })
            )
          );
        });
        return stranded.length;
      })
    );
    return counts.reduce((sum, n) => sum + n, 0);
  }

  public async sync(userId: string, tables = FINANCE_TABLE_NAMES): Promise<SyncDomainResult> {
    if (!userId || userId === 'local-demo-user') {
      return { pushed: 0, pulled: 0, status: 'success' };
    }

    const changedTables = new Set<SyncTableName>();
    await Promise.all(tables.map(async (table) => {
      if (await this.migrateOrphanedRecords(userId, [table])) changedTables.add(table);
    }));
    const specs = buildFinanceSpecs(this.logger);

    let pushed = 0;
    let pulled = 0;
    let hasError = false;
    const collect = (results: FinanceStepResult[]) => {
      for (const res of results) {
        pushed += res.pushed;
        pulled += res.pulled;
        if (res.hasError) hasError = true;
      }
    };

    for (const tier of [specs.tier1, specs.tier2, specs.tier3]) {
      collect(await Promise.all(tier.filter((spec) => tables.includes(spec.localTable)).map(async (spec) => {
        const result = await syncEntity(this.deps, userId, spec);
        if (result.pulled || result.pushed) changedTables.add(spec.localTable);
        return result;
      })));
    }
    return { pushed, pulled, changedTables: [...changedTables], status: hasError ? 'partial_failure' : 'success' };
  }
}
