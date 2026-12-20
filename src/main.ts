import { Logger, StandardSchemaValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { NotFoundPageFilter } from './site/not-found.filter.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.enableShutdownHooks();
  // Validates every parameter that declares a Zod schema (@Query({ schema })).
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.useGlobalFilters(new NotFoundPageFilter(app.get(HttpAdapterHost).httpAdapter));
  app.use(compression());
  // HTTPS-only headers (upgrade-insecure-requests, HSTS) belong to production,
  // where the tunnel terminates TLS. Locally the site is served over plain
  // http (localhost, LAN, Tailscale IP), and those headers make the browser
  // retry every asset over https and fail with a TLS error.
  const production = app.get(ConfigService).get<string>('NODE_ENV') === 'production';
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'style-src': ["'self'", 'https://fonts.googleapis.com'],
          'font-src': ["'self'", 'https://fonts.gstatic.com'],
          'upgrade-insecure-requests': production ? [] : null,
        },
      },
      strictTransportSecurity: production,
    }),
  );
  // Behind the Pi's tunnel: trust the first proxy for client IPs.
  app.set('trust proxy', 1);
  app.use('/mcp', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });
  const port = app.get(ConfigService).getOrThrow<number>('PORT');
  await app.listen(port);
  new Logger('Bootstrap').log(`firstlook listening on :${port}`);
}
await bootstrap();
