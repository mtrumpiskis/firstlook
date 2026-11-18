import { Module } from '@nestjs/common';
import { WatchlistService } from '../watchlist/watchlist.service.js';
import { PipelineService } from './pipeline.service.js';
import { CollectScheduler } from './scheduler.service.js';

@Module({
  providers: [PipelineService, WatchlistService, CollectScheduler],
  exports: [PipelineService, WatchlistService],
})
export class PipelineModule {}
