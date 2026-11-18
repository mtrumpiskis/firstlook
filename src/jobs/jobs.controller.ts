import { Body, Controller, Get, Headers, HttpCode, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { list } from './jobs.logic.js';
import { JobsService } from './jobs.service.js';

const SIGNED_IN_PAGE = 48;

const jobsQuerySchema = z.object({
  q: z.string().max(100).optional(),
  family: z.string().max(40).optional(),
  levels: z.string().max(200).optional(),
  regions: z.string().max(300).optional(),
  statuses: z.string().max(100).optional(),
  since: z.enum(['today', '7d', 'any']).optional(),
  unseen: z.enum(['1', 'true']).optional(),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});
type JobsQueryDto = z.infer<typeof jobsQuerySchema>;

const signupSchema = z.object({
  email: z.email().max(200),
  company: z.string().trim().max(120).default(''),
});
type SignupDto = z.infer<typeof signupSchema>;

@Controller('api')
export class JobsController {
  constructor(
    private readonly jobs: JobsService,
    private readonly config: ConfigService,
  ) {}

  /**
   * The public job grid. Anonymous visitors get the first PUBLIC_JOB_LIMIT
   * matches and `locked: true`; a signed-up visitor (x-firstlook-token) pages
   * through everything.
   */
  @Get('jobs')
  async list(
    @Query({ schema: jobsQuerySchema }) query: JobsQueryDto,
    @Headers('x-firstlook-token') token?: string,
  ) {
    const signedIn = await this.jobs.isSignedIn(token);
    const limit = signedIn ? SIGNED_IN_PAGE : this.config.getOrThrow<number>('PUBLIC_JOB_LIMIT');
    const offset = signedIn ? query.offset : 0;
    const result = await this.jobs.search({
      q: query.q?.trim() || undefined,
      family: query.family,
      levels: list(query.levels),
      regions: list(query.regions),
      statuses: list(query.statuses),
      since: query.since === 'any' ? undefined : query.since,
      unseen: Boolean(query.unseen),
      offset,
      limit,
    });
    return { ...result, offset, limit, signedIn, locked: !signedIn && result.matching > limit };
  }

  /**
   * One job for the detail modal. Not gated: the apply link points at the
   * employer's own public page, so hiding it would only annoy visitors.
   * Sign-up is driven by the grid limit instead.
   */
  @Get('jobs/:id')
  async detail(@Param('id') id: string) {
    if (!z.uuid().safeParse(id).success) throw new NotFoundException();
    const job = await this.jobs.detail(id);
    if (!job) throw new NotFoundException();
    return job;
  }

  @Get('summary')
  summary() {
    return this.jobs.summary();
  }

  @Post('signups')
  @HttpCode(201)
  async signUp(@Body({ schema: signupSchema }) body: SignupDto) {
    return { token: await this.jobs.signUp(body.email, body.company) };
  }
}
