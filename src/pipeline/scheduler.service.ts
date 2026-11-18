import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { DescriptionsService } from '../summaries/descriptions.service.js';
import { SummariesService } from '../summaries/summaries.service.js';
import { WatchlistService } from '../watchlist/watchlist.service.js';
import { PipelineService } from './pipeline.service.js';

/**
 * Seeds the watchlist, then collects on COLLECT_CRON (hourly by default).
 * After each collection it fetches descriptions for new jobs, then AI
 * summaries for those, so job pages have both.
 */
@Injectable()
export class CollectScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(CollectScheduler.name);

  constructor(
    private readonly pipeline: PipelineService,
    private readonly watchlist: WatchlistService,
    private readonly descriptions: DescriptionsService,
    private readonly summaries: SummariesService,
    private readonly registry: SchedulerRegistry,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap() {
    await this.watchlist.seed();
    await this.pipeline.reclassify();
    const cron = this.config.getOrThrow<string>('COLLECT_CRON');
    const job = CronJob.from({
      cronTime: cron,
      timeZone: 'Europe/Malta',
      onTick: () => void this.collect('scheduled'),
    });
    this.registry.addCronJob('collect', job);
    job.start();
    this.logger.log(`Collection scheduled: "${cron}" (Europe/Malta)`);
    if (this.config.get<boolean>('COLLECT_ON_BOOT')) void this.collect('boot');
  }

  private async collect(reason: string) {
    try {
      this.logger.log(`Collection started (${reason})`);
      await this.pipeline.runAll();
      await this.descriptions.backfill();
      await this.summaries.backfill();
    } catch (err) {
      this.logger.error(`Collection crashed: ${err instanceof Error ? err.stack : String(err)}`);
    }
  }
}
