import { Module } from '@nestjs/common';
import { SummariesModule } from '../summaries/summaries.module.js';
import { WatchlistService } from '../watchlist/watchlist.service.js';
import { PipelineService } from './pipeline.service.js';
import { CollectScheduler } from './scheduler.service.js';

@Module({
  imports: [SummariesModule],
  providers: [PipelineService, WatchlistService, CollectScheduler],
  exports: [PipelineService, WatchlistService],
})
export class PipelineModule {}
