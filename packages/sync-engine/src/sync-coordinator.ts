import { type ISynchronizer, type SyncLogger, type SyncReport, noopSyncLogger } from './types';

export interface SyncCoordinatorCallbacks {
  logger?: SyncLogger;
  onSyncStart?: () => void;
  onSyncEnd?: (report: SyncReport) => void;
}

export class SyncCoordinator {
  private synchronizers: ISynchronizer[];
  private logger: SyncLogger;
  private onSyncStart?: () => void;
  private onSyncEnd?: (report: SyncReport) => void;

  constructor(synchronizers: ISynchronizer[], callbacks?: SyncCoordinatorCallbacks) {
    this.synchronizers = [...synchronizers];
    this.logger = callbacks?.logger ?? noopSyncLogger;
    this.onSyncStart = callbacks?.onSyncStart;
    this.onSyncEnd = callbacks?.onSyncEnd;
  }

  public registerSynchronizer(synchronizer: ISynchronizer): void {
    this.synchronizers.push(synchronizer);
  }

  public async syncAll(userId: string | null): Promise<SyncReport> {
    const report: SyncReport = {
      timestamp: new Date().toISOString(),
      globalStatus: 'healthy',
      details: {},
    };

    if (!userId) {
      this.logger.warn('[SyncCoordinator] Sync skipped: No authenticated user session.');
      report.globalStatus = 'failed';
      return report;
    }

    if (this.synchronizers.length === 0) {
      return report;
    }

    this.onSyncStart?.();
    let failedDomains = 0;

    await Promise.all(
      this.synchronizers.map(async (synchronizer) => {
        try {
          this.logger.info(
            `[SyncCoordinator] Initializing sync pipeline for domain: ${synchronizer.domainName}`
          );
          const result = await synchronizer.sync(userId);

          if (result.changedTables?.length) {
            report.changedTables = [...new Set([...(report.changedTables ?? []), ...result.changedTables])];
          }

          if (result.status === 'partial_failure') {
            failedDomains++;
            report.details[synchronizer.domainName] = {
              status: 'failed',
              error: result.errors?.join('; ') || 'Partial synchronization failure',
              pushed: result.pushed,
              pulled: result.pulled,
            };
          } else {
            report.details[synchronizer.domainName] = {
              status: 'success',
              pushed: result.pushed,
              pulled: result.pulled,
            };
          }
        } catch (error: unknown) {
          failedDomains++;
          const message =
            error instanceof Error ? error.message : String(error || 'Unknown synchronization error');
          this.logger.error(
            `[SyncCoordinator] Critical boundary failure inside [${synchronizer.domainName}] domain:`,
            error
          );

          report.details[synchronizer.domainName] = {
            status: 'failed',
            error: message,
            pushed: 0,
            pulled: 0,
          };
        }
      })
    );

    if (failedDomains === this.synchronizers.length) {
      report.globalStatus = 'failed';
    } else if (failedDomains > 0) {
      report.globalStatus = 'degraded';
    } else {
      report.globalStatus = 'healthy';
    }

    this.onSyncEnd?.(report);
    return report;
  }
}
