import { Module } from '@nestjs/common';
import { DigestController } from './digest.controller.js';
import { DigestService } from './digest.service.js';
import { MailerService } from './mailer.service.js';

@Module({
  controllers: [DigestController],
  providers: [DigestService, MailerService],
  exports: [DigestService],
})
export class DigestModule {}
