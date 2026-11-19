import { Body, Controller, Headers, HttpCode, Ip, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { clientKey, VISIT_LIMIT } from '../throttle.js';
import { visitSchema, type VisitDto } from './visits.logic.js';
import { VisitsService } from './visits.service.js';

@Controller('api')
export class VisitsController {
  constructor(private readonly visits: VisitsService) {}

  /** The page-view beacon from /visit.js. Read the numbers with admin_site_stats. */
  @Throttle(VISIT_LIMIT)
  @Post('visits')
  @HttpCode(204)
  async visit(
    @Body({ schema: visitSchema }) body: VisitDto,
    @Headers() headers: Record<string, string | undefined>,
    @Ip() ip: string,
  ): Promise<void> {
    await this.visits.record(body, {
      ip: clientKey({ headers, ip }),
      userAgent: headers['user-agent'],
      country: headers['cf-ipcountry'],
      host: headers.host,
    });
  }
}
