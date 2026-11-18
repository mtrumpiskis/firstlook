import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ServeStaticModule } from '@nestjs/serve-static';
import { TypeOrmModule } from '@nestjs/typeorm';
import { validateConfig, type AppConfig } from './config.js';
import { dataSourceOptions } from './database/options.js';
import { HealthController } from './health.controller.js';
import { JobsModule } from './jobs/jobs.module.js';
import { LogosModule } from './logos/logos.module.js';
import { FirstlookMcpModule } from './mcp/firstlook-mcp.module.js';
import { PipelineModule } from './pipeline/pipeline.module.js';
import { SiteModule } from './site/site.module.js';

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
    // The public website: plain HTML/CSS/JS in public/, no build step.
    ServeStaticModule.forRoot({
      rootPath: join(import.meta.dirname, '..', 'public'),
      // Server-rendered pages (src/site) are excluded so they reach their controller.
      exclude: ['/api/{*path}', '/mcp', '/mcp/{*path}', '/health/{*path}', '/jobs/{*path}', '/igaming-jobs', '/igaming-jobs/{*path}', '/companies/{*path}', '/sitemap.xml'],
      // /about serves about.html.
      serveStaticOptions: { extensions: ['html'] },
    }),
    PipelineModule,
    JobsModule,
    LogosModule,
    FirstlookMcpModule,
    SiteModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
