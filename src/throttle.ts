// Per-visitor request limits (@nestjs/throttler, in memory: one app instance).
// The Pi has one CPU, and a few endpoints write rows or start outbound or paid
// work, so one client must not be able to hog them.

/** Every API route and server-rendered page: generous, so a crawler slows down rather than stops. */
export const DEFAULT_LIMIT = { ttl: 60_000, limit: 300 };
/** POST /api/signups writes a row per new email: a handful per visitor is plenty. */
export const SIGNUP_LIMIT = { default: { ttl: 10 * 60_000, limit: 5 } };
/** /email/confirm and /email/unsubscribe write a row each: a person clicks a link or two. */
export const EMAIL_LINK_LIMIT = { default: { ttl: 10 * 60_000, limit: 20 } };
/** POST /api/contact writes a row per message: a few per visitor is plenty. */
export const CONTACT_LIMIT = { default: { ttl: 10 * 60_000, limit: 5 } };
/** POST /api/visits writes or bumps a row per page view: nobody reads 60 pages a minute. */
export const VISIT_LIMIT = { default: { ttl: 60_000, limit: 60 } };
/** GET /api/jobs/:id/summary may start a model call: one person reads a few jobs a minute. */
export const SUMMARY_LIMIT = { default: { ttl: 60_000, limit: 30 } };
/** A grid of 48 cards loads 48 logos at once, and infinite scroll loads more. */
export const LOGO_LIMIT = { default: { ttl: 60_000, limit: 600 } };

/**
 * Who is asking. In production every request arrives through the Cloudflare
 * tunnel (the port is bound to loopback), so Cloudflare's CF-Connecting-IP is
 * the visitor and cannot be forged from outside. Locally it falls back to the
 * socket address.
 */
export function clientKey(req: { headers?: Record<string, string | string[] | undefined>; ip?: string }): string {
  const cf = req.headers?.['cf-connecting-ip'];
  const value = Array.isArray(cf) ? cf[0] : cf;
  return value?.trim() || req.ip || 'unknown';
}
