import { Module } from '@nestjs/common';
import { JobsController } from './jobs.controller.js';
import { JobsService } from './jobs.service.js';
import { SummariesService } from '../summaries/summaries.service.js';

@Module({
  controllers: [JobsController],
  providers: [JobsService, SummariesService],
  exports: [JobsService],
})
export class JobsModule {}
