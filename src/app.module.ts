import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { validateConfig, type AppConfig } from './config.js';
import { dataSourceOptions } from './database/options.js';
import { AgentsModule } from './agents/agents.module.js';
import { ContactModule } from './contact/contact.module.js';
import { DigestModule } from './digest/digest.module.js';
import { HealthController } from './health.controller.js';
import { JobsModule } from './jobs/jobs.module.js';
import { LogosModule } from './logos/logos.module.js';
import { FirstlookMcpModule } from './mcp/firstlook-mcp.module.js';
import { PipelineModule } from './pipeline/pipeline.module.js';
import { SiteModule } from './site/site.module.js';
import { VisitsModule } from './visits/visits.module.js';
import { clientKey, DEFAULT_LIMIT } from './throttle.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateConfig, cache: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) =>
        dataSourceOptions({
          DB_HOST: config.get('DB_HOST'),
          DB_PORT: config.get('DB_PORT'),
          DB_NAME: config.get('DB_NAME'),
          DB_USERNAME: config.get('DB_USERNAME'),
          DB_PASSWORD: config.get('DB_PASSWORD'),
          DB_SYNCHRONIZE: config.get('DB_SYNCHRONIZE'),
        }),
    }),
    ScheduleModule.forRoot(),
    // Per-visitor limits for every controller route (static files are not routes). See throttle.ts.
    ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ...DEFAULT_LIMIT }], getTracker: (req) => clientKey(req) }),
    // The public website: plain HTML/CSS/JS in public/, no build step.
    ServeStaticModule.forRoot({
      rootPath: join(import.meta.dirname, '..', 'public'),
      // Server-rendered pages (src/site) are excluded so they reach their controller.
      exclude: ['/', '/api/{*path}', '/mcp', '/mcp/{*path}', '/health/{*path}', '/jobs/{*path}', '/igaming-jobs', '/igaming-jobs/{*path}', '/companies/{*path}', '/compliance-jobs', '/sitemap.xml', '/email/{*path}', '/llms.txt', '/.well-known/{*path}'],
      // Never '*' (the default): it sends index.html with 200 for every unknown path instead of a 404 (NotFoundPageFilter).
      renderPath: '/',
      // /about serves about.html. No index: / is SiteController.home, which writes the jobs into index.html.
      serveStaticOptions: { extensions: ['html'], index: false },
    }),
    PipelineModule,
    JobsModule,
    LogosModule,
    FirstlookMcpModule,
    SiteModule,
    ContactModule,
    DigestModule,
    VisitsModule,
    AgentsModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
