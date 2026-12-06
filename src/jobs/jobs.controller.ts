import { Body, Controller, Get, Headers, HttpCode, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { DigestService } from '../digest/digest.service.js';
import { cleanFilters } from '../digest/filters.js';
import { SummariesService } from '../summaries/summaries.service.js';
import { SIGNUP_LIMIT, SUMMARY_LIMIT } from '../throttle.js';
import { z } from 'zod';
import { list } from './jobs.logic.js';
import { JobsService } from './jobs.service.js';
import { regionForCountry } from '../pipeline/location.js';
import { canonicalLanguage } from '../pipeline/languages.js';
import { canonicalEmployment, canonicalWorkplace } from '../pipeline/worktype.js';

const PAGE_SIZE = 48;

const jobsQuerySchema = z.object({
  q: z.string().max(100).optional(),
  family: z.string().max(40).optional(),
  levels: z.string().max(200).optional(),
  regions: z.string().max(300).optional(),
  languages: z.string().max(300).optional(),
  workplaces: z.string().max(100).optional(),
  employments: z.string().max(100).optional(),
  statuses: z.string().max(100).optional(),
  since: z.enum(['today', '7d', 'any']).optional(),
  age: z.enum(['recent', 'old', 'any']).optional(),
  unseen: z.enum(['1', 'true']).optional(),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});
type JobsQueryDto = z.infer<typeof jobsQuerySchema>;

const signupSchema = z.object({
  email: z.email().max(200),
  company: z.string().trim().max(120).default(''),
  // Daily email filters; unknown values are dropped (cleanFilters). Empty = all.
  regions: z.array(z.string().max(40)).max(60).default([]),
  families: z.array(z.string().max(40)).max(30).default([]),
});
type SignupDto = z.infer<typeof signupSchema>;

@Controller('api')
export class JobsController {
  constructor(
    private readonly jobs: JobsService,
    private readonly summaries: SummariesService,
    private readonly digest: DigestService,
  ) {}

  /**
   * The public job grid, open to everyone (every job also has its own page for
   * search engines). `signedIn` only tells the page to hide the sign-up prompts.
   * Jobs in the visitor's country come first when no location filter is set;
   * nothing is hidden.
   */
  @Get('jobs')
  async list(
    @Query({ schema: jobsQuerySchema }) query: JobsQueryDto,
    @Headers('x-firstlook-token') token?: string,
    @Headers('cf-ipcountry') country?: string,
  ) {
    const signedIn = await this.jobs.isSignedIn(token);
    const limit = PAGE_SIZE;
    const offset = query.offset;
    const result = await this.jobs.search({
      q: query.q?.trim() || undefined,
      family: query.family,
      levels: list(query.levels),
      regions: list(query.regions),
      languages: list(query.languages).map(canonicalLanguage).filter((l): l is string => l !== null),
      workplaces: list(query.workplaces).map(canonicalWorkplace).filter((w) => w !== null),
      employments: list(query.employments).map(canonicalEmployment).filter((e) => e !== null),
      statuses: list(query.statuses),
      since: query.since === 'any' ? undefined : query.since,
      age: query.age === 'any' ? undefined : query.age,
      unseen: Boolean(query.unseen),
      prefer: regionForCountry(country) ?? undefined,
      offset,
      limit,
    });
    return { ...result, offset, limit, signedIn };
  }

  /**
   * One job for the detail modal.
   */
  @Get('jobs/:id')
  async detail(@Param('id') id: string) {
    if (!z.uuid().safeParse(id).success) throw new NotFoundException();
    const job = await this.jobs.detail(id);
    if (!job) throw new NotFoundException();
    return job;
  }

  /**
   * The AI summary of the employer's description, generated on first request
   * (a few seconds) and stored. `status: 'unavailable'` carries the reason;
   * the modal then points to the employer's page instead.
   */
  @Throttle(SUMMARY_LIMIT)
  @Get('jobs/:id/summary')
  async summary(@Param('id') id: string) {
    if (!z.uuid().safeParse(id).success) throw new NotFoundException();
    const result = await this.summaries.forJob(id);
    if (!result) throw new NotFoundException();
    return result;
  }

  /**
   * Counts for the pills and header. `visitorRegion` is the region of the
   * visitor's country (Cloudflare's CF-IPCountry; not stored), or null.
   */
  @Get('summary')
  async counts(@Headers('cf-ipcountry') country?: string) {
    return { ...(await this.jobs.summary()), visitorRegion: regionForCountry(country) };
  }

  /**
   * Stores the address and emails a confirmation link (double opt-in: the
   * daily email only goes to confirmed addresses). `emailing` is false while
   * no SMTP provider is configured, so the page does not say "check your inbox".
   * The answer is the same whether or not the address was already signed up.
   */
  @Throttle(SIGNUP_LIMIT)
  @Post('signups')
  @HttpCode(201)
  async signUp(@Body({ schema: signupSchema }) body: SignupDto) {
    const token = await this.jobs.signUp(body.email, body.company, cleanFilters(body));
    await this.digest.requestConfirmation(body.email);
    return { token, emailing: this.digest.enabled };
  }
}
