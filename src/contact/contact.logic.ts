// The contact form's rules, kept pure so they can be tested without a database.
import { z } from 'zod';

export const CONTACT_TOPICS = ['company', 'job', 'mcp', 'other'] as const;

export const contactSchema = z.object({
  name: z.string().trim().max(120).default(''),
  email: z.email().max(200),
  topic: z.enum(CONTACT_TOPICS).default('other'),
  message: z.string().trim().min(10).max(4000),
  /** The page the form was opened on. Only a path is kept. */
  page: z.string().max(300).default(''),
  /** Honeypot: hidden from people, filled in by naive bots. */
  website: z.string().max(300).default(''),
});
export type ContactDto = z.infer<typeof contactSchema>;

/** Most messages any hour, across all visitors: a flood is not stored. */
export const CONTACT_MAX_PER_HOUR = 60;

/** A bot filled the hidden field: answer as if accepted, store nothing. */
export function isBot(input: Pick<ContactDto, 'website'>): boolean {
  return input.website.trim() !== '';
}

/** Keeps only a same-site path from the page value (no host, query or fragment). */
export function pagePath(page: string): string {
  const path = page.split(/[?#]/)[0] ?? '';
  return /^\/(?!\/)[\w\-./]*$/.test(path) ? path.slice(0, 200) : '';
}
