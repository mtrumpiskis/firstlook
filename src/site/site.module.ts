import { Module } from '@nestjs/common';
import { JobsModule } from '../jobs/jobs.module.js';
import { SummariesModule } from '../summaries/summaries.module.js';
import { SiteController } from './site.controller.js';
import { SiteService } from './site.service.js';

@Module({
  imports: [JobsModule, SummariesModule],
  controllers: [SiteController],
  providers: [SiteService],
})
export class SiteModule {}
