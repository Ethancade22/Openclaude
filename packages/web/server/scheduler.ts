import { persistPipelineResult, type PipelineState } from './routes/pipeline.js';
import { loadAlgorithmPreferences } from './routes/algorithm.js';

type Logger = Pick<Console, 'error' | 'log' | 'warn'>;

export interface ScheduledAIHOTSyncOptions {
  enabled: boolean;
  intervalMs: number;
  mode: 'selected' | 'all';
  take: number;
  logger?: Logger;
  runOnStart?: boolean;
}

export interface ScheduledAIHOTSync {
  runOnce: () => Promise<void>;
  stop: () => void;
}

export function startScheduledAIHOTSync(
  state: PipelineState,
  options: ScheduledAIHOTSyncOptions,
): ScheduledAIHOTSync | undefined {
  const logger = options.logger ?? console;

  if (!options.enabled) {
    logger.log('Scheduled AIHOT sync disabled because the source is disabled.');
    return undefined;
  }

  if (!Number.isFinite(options.intervalMs) || options.intervalMs <= 0) {
    logger.log('Scheduled AIHOT sync disabled because intervalMs is not positive.');
    return undefined;
  }

  let isRunning = false;

  async function runOnce(): Promise<void> {
    if (isRunning) {
      logger.warn('Scheduled AIHOT sync skipped because a previous run is still active.');
      return;
    }

    isRunning = true;
    try {
      const sourcePreferences = await state.storage.listContentSources();
      const algorithmPreferences = await loadAlgorithmPreferences(state.storage);
      const getExistingUrls = (urls: string[]) => state.storage.getExistingUrls(urls);
      const result = await state.pipeline.runFromAIHOT({
        mode: options.mode,
        take: options.take,
        sourcePreferences,
        algorithmPreferences,
        getExistingUrls,
      });

      await persistPipelineResult(state, result);
      logger.log(`Scheduled AIHOT sync completed: ${result.items.length} items, ${result.recommendations.length} recommendations.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.error(`Scheduled AIHOT sync failed: ${message}`);
    } finally {
      isRunning = false;
    }
  }

  const timer = setInterval(() => {
    void runOnce();
  }, options.intervalMs);
  (timer as { unref?: () => void }).unref?.();

  logger.log(`Scheduled AIHOT sync started; interval=${options.intervalMs}ms.`);

  if (options.runOnStart) {
    void runOnce();
  }

  return {
    runOnce,
    stop: () => clearInterval(timer),
  };
}
