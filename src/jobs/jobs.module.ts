import { Module } from '@nestjs/common';
import { JobsController } from './jobs.controller.js';
import { JobsService } from './jobs.service.js';
import { SummariesModule } from '../summaries/summaries.module.js';
import { DigestModule } from '../digest/digest.module.js';

@Module({
  imports: [SummariesModule, DigestModule],
  controllers: [JobsController],
  providers: [JobsService],
  exports: [JobsService],
})
export class JobsModule {}
