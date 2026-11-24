import { z } from 'zod';

// Env vars arrive as strings. An empty string behaves like unset, so the
// `cp .env.example .env` placeholders fall back to defaults instead of
// coercing to 0 or failing a min-length check.
const blankAsUnset = (value: unknown) =>
  value === '' || value === undefined ? undefined : value;
const bool = (fallback: boolean) =>
  z.preprocess(
    blankAsUnset,
    z
      .enum(['true', 'false', '1', '0'])
      .default(fallback ? 'true' : 'false')
      .transform((v) => v === 'true' || v === '1'),
  );

const port = z.coerce.number().int().min(0).max(65535);

export const configSchema = z.object({
  NODE_ENV: z.preprocess(blankAsUnset, z.enum(['development', 'production', 'test']).default('development')),
  PORT: z.preprocess(blankAsUnset, port.default(3000)),
  DB_HOST: z.string().min(1),
  DB_PORT: z.preprocess(blankAsUnset, port),
  DB_NAME: z.string().min(1),
  DB_USERNAME: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  // Local dev follows the entities; production runs the committed migrations
  // on boot instead (docker-compose.prod.yaml sets this to false).
  DB_SYNCHRONIZE: bool(true),
  COLLECT_CRON: z.preprocess(blankAsUnset, z.string().default('0 * * * *')),
  COLLECT_ON_BOOT: bool(false),
  ADMIN_MCP_KEY: z.preprocess(blankAsUnset, z.string().min(24).optional()),
  USER_AGENT: z.preprocess(
    blankAsUnset,
    z.string().default('firstlook-collector/0.1 (+https://firstlookroles.com)'),
  ),
  // Egress proxy for sources that block by IP (adapters with proxied: true).
  // Prod: socks5h://warp:1080, the WARP sidecar. Unset: everything goes direct.
  SCRAPER_PROXY_URL: z.preprocess(blankAsUnset, z.string().regex(/^(socks5h?|https?):\/\//).optional()),
  // AI summaries in the job modal. Unset key: the modal shows no summary.
  OPENAI_API_KEY: z.preprocess(blankAsUnset, z.string().min(20).optional()),
  // A cheap tier is plenty for summarising one job ad (~$0.001 each).
  SUMMARY_MODEL: z.preprocess(blankAsUnset, z.string().default('gpt-5.6-luna')),
  // Job descriptions fetched after each hourly collection (job pages need them).
  DESCRIPTION_FETCH_PER_RUN: z.preprocess(blankAsUnset, z.coerce.number().int().min(0).max(5_000).default(200)),
  // New summaries per hour across all visitors (each is one paid model call).
  SUMMARY_MAX_PER_HOUR: z.preprocess(blankAsUnset, z.coerce.number().int().min(0).max(10_000).default(60)),
  // Summaries made ahead of any visit after each hourly run, for the job pages
  // (~$0.001 each). 0 turns the backfill off.
  SUMMARY_BACKFILL_PER_RUN: z.preprocess(blankAsUnset, z.coerce.number().int().min(0).max(5_000).default(150)),
  // Outgoing email (sign-up confirmations and the daily email), any SMTP
  // provider: smtps://user:pass@host:465 or smtp://user:pass@host:587 (STARTTLS).
  // Unset: nothing is sent, sign-ups are stored as before.
  SMTP_URL: z.preprocess(blankAsUnset, z.string().regex(/^smtps?:\/\//).optional()),
  MAIL_FROM: z.preprocess(blankAsUnset, z.string().default('firstlook <jobs@firstlookroles.com>')),
  // When the daily email goes out, in UTC (the copy says "12:00 UTC"). The hourly collection runs at :00.
  DIGEST_CRON: z.preprocess(blankAsUnset, z.string().default('5 12 * * *')),
  // Jobs listed in one email; the rest are a link to the site.
  DIGEST_MAX_JOBS: z.preprocess(blankAsUnset, z.coerce.number().int().min(1).max(500).default(60)),
  // Confirmation emails per hour across all sign-ups (each one goes to an address nobody has verified yet).
  CONFIRM_MAX_PER_HOUR: z.preprocess(blankAsUnset, z.coerce.number().int().min(0).max(1_000).default(30)),
});

export type AppConfig = z.infer<typeof configSchema>;

/** Used by ConfigModule: aborts boot with a readable message on bad env. */
export function validateConfig(env: Record<string, unknown>): AppConfig {
  const parsed = configSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid configuration: ${issues}`);
  }
  return { ...env, ...parsed.data } as AppConfig;
}
