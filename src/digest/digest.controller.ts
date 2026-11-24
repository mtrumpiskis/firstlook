import { Body, Controller, Get, HttpCode, Post, Query, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { emailLinkPage, emailPreferencesPage } from '../site/render.js';
import { EMAIL_LINK_LIMIT } from '../throttle.js';
import { isMailToken } from './digest.logic.js';
import { DigestService } from './digest.service.js';
import { cleanFilters, FILTER_FAMILIES, FILTER_REGIONS } from './filters.js';

function sendPage(res: Response, status: number, html: string) {
  res.status(status).type('html').set('cache-control', 'no-store').set('x-robots-tag', 'noindex').send(html);
}

const BAD_LINK = {
  heading: 'This link does not work',
  text: 'It may be incomplete (some email apps cut long links) or from an address that was removed. Sign up again on the home page and we will send a fresh one.',
};

/**
 * The links in our emails. Confirming is a GET (one click from the email).
 * Unsubscribing shows a button first, because mail scanners open GET links on
 * their own; the button and the List-Unsubscribe one-click header both POST.
 */
@Controller('email')
export class DigestController {
  constructor(private readonly digest: DigestService) {}

  @Throttle(EMAIL_LINK_LIMIT)
  @Get('confirm')
  async confirm(@Query('t') token: unknown, @Res() res: Response) {
    const ok = isMailToken(token) && (await this.digest.confirm(token));
    sendPage(res, ok ? 200 : 404, ok
      ? emailLinkPage({ path: '/email/confirm', heading: "You're subscribed", text: 'Every day at midday (12:00 UTC) you will get the iGaming jobs that opened in the last 24 hours. Every email has a one-click unsubscribe link.' })
      : emailLinkPage({ path: '/email/confirm', ...BAD_LINK }));
  }

  @Throttle(EMAIL_LINK_LIMIT)
  @Get('unsubscribe')
  unsubscribePage(@Query('t') token: unknown, @Res() res: Response) {
    if (!isMailToken(token)) return sendPage(res, 404, emailLinkPage({ path: '/email/unsubscribe', ...BAD_LINK }));
    sendPage(res, 200, emailLinkPage({
      path: '/email/unsubscribe',
      heading: 'Unsubscribe from the daily email?',
      text: 'You will stop getting the daily list of new iGaming jobs. You can sign up again any time.',
      form: { action: `/email/unsubscribe?t=${encodeURIComponent(token)}`, label: 'Unsubscribe' },
    }));
  }

  @Throttle(EMAIL_LINK_LIMIT)
  @Post('unsubscribe')
  @HttpCode(200)
  async unsubscribe(@Query('t') token: unknown, @Res() res: Response) {
    const ok = isMailToken(token) && (await this.digest.unsubscribe(token));
    sendPage(res, ok ? 200 : 404, ok
      ? emailLinkPage({ path: '/email/unsubscribe', heading: "You're unsubscribed", text: 'No more daily emails will be sent to this address. The jobs stay on the site, updated every hour.' })
      : emailLinkPage({ path: '/email/unsubscribe', ...BAD_LINK }));
  }

  /** "Change filters" in every daily email: the subscriber's countries and areas. */
  @Throttle(EMAIL_LINK_LIMIT)
  @Get('preferences')
  async preferencesPage(@Query('t') token: unknown, @Res() res: Response) {
    const chosen = isMailToken(token) ? await this.digest.filtersFor(token) : null;
    if (!isMailToken(token) || !chosen) return sendPage(res, 404, emailLinkPage({ path: '/email/preferences', ...BAD_LINK }));
    sendPage(res, 200, this.preferences(token, chosen, false));
  }

  @Throttle(EMAIL_LINK_LIMIT)
  @Post('preferences')
  @HttpCode(200)
  async savePreferences(@Query('t') token: unknown, @Body() body: unknown, @Res() res: Response) {
    const form = (body && typeof body === 'object' ? body : {}) as { regions?: unknown; families?: unknown };
    const filters = cleanFilters(form);
    const ok = isMailToken(token) && (await this.digest.setFilters(token, filters));
    if (!ok) return sendPage(res, 404, emailLinkPage({ path: '/email/preferences', ...BAD_LINK }));
    sendPage(res, 200, this.preferences(token, filters, true));
  }

  private preferences(token: string, chosen: { regions: string[]; families: string[] }, saved: boolean) {
    return emailPreferencesPage({ action: `/email/preferences?t=${encodeURIComponent(token)}`, regions: FILTER_REGIONS, families: FILTER_FAMILIES, chosen, saved });
  }
}
