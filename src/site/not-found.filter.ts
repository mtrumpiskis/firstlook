import { ArgumentsHost, Catch, NotFoundException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Request, Response } from 'express';
import { notFoundPage } from './render.js';
import { landingHeading, landingPath, REGION_FACETS } from './seo.js';

/** The site's "Page not found" page, with a few ways back in. */
export function notFoundHtml(path: string): string {
  const links = REGION_FACETS.slice(0, 5).map((r) => ({ label: landingHeading(undefined, r), href: landingPath(undefined, r) }));
  return notFoundPage(path, [{ label: 'Search all jobs', href: '/' }, ...links]);
}

/** Machine paths keep Nest's JSON 404; only a browser asking for a page gets the HTML one. */
export function wantsHtml404(method: string, path: string, accept: string | undefined): boolean {
  if (method !== 'GET' && method !== 'HEAD') return false;
  if (/^\/(api|mcp|health|\.well-known)(\/|$)/.test(path)) return false;
  return (accept ?? '').includes('text/html');
}

/**
 * Unknown paths answer a real 404. The static module used to send the home
 * page with 200 for any path, so crawlers and agents saw every URL as existing.
 */
@Catch(NotFoundException)
export class NotFoundPageFilter extends BaseExceptionFilter {
  override catch(exception: NotFoundException, host: ArgumentsHost) {
    const req = host.switchToHttp().getRequest<Request>();
    const res = host.switchToHttp().getResponse<Response>();
    if (!res.headersSent && wantsHtml404(req.method, req.path, req.headers.accept)) {
      res.status(404).type('html').set('cache-control', 'public, max-age=300').send(notFoundHtml(req.path));
      return;
    }
    super.catch(exception, host);
  }
}
