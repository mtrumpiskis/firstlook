import { Module } from '@nestjs/common';
import { DescriptionsService } from './descriptions.service.js';
import { SummariesService } from './summaries.service.js';

@Module({
  providers: [DescriptionsService, SummariesService],
  exports: [DescriptionsService, SummariesService],
})
export class SummariesModule {}
