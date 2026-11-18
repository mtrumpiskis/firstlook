import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { LOGO_LIMIT } from '../throttle.js';
import { LogosService } from './logos.service.js';

@Controller('api/logos')
export class LogosController {
  constructor(private readonly logos: LogosService) {}

  /** A company's logo image, or 404 (the page then keeps the initials). */
  @Throttle(LOGO_LIMIT)
  @Get(':slug')
  async logo(@Param('slug') slug: string, @Res() res: Response) {
    if (!/^[a-z0-9-]{1,80}$/.test(slug)) throw new NotFoundException();
    const logo = await this.logos.forSlug(slug);
    if (!logo) throw new NotFoundException();
    res.set({
      'content-type': logo.contentType,
      'cache-control': 'public, max-age=86400, stale-while-revalidate=604800',
      // The bytes come from third-party sites; an SVG opened directly must not run anything.
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'x-content-type-options': 'nosniff',
    });
    res.send(logo.body);
  }
}
