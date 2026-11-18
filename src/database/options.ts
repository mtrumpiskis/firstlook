import 'reflect-metadata';
import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';
import { ENTITIES } from '../entities/index.js';

/** Shared by the app (via TypeOrmModule) and the migration CLI. */
export function dataSourceOptions(env: {
  DB_HOST: string; DB_PORT: number; DB_NAME: string; DB_USERNAME: string; DB_PASSWORD: string; DB_SYNCHRONIZE: boolean;
}): DataSourceOptions {
  return {
    type: 'postgres',
    host: env.DB_HOST,
    port: env.DB_PORT,
    database: env.DB_NAME,
    username: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    entities: ENTITIES,
    // Compiled migrations live next to this file in dist/.
    migrations: [join(import.meta.dirname, 'migrations', '*.js')],
    migrationsTableName: 'typeorm_migrations',
    migrationsTransactionMode: 'all',
    synchronize: env.DB_SYNCHRONIZE,
    // Production applies pending migrations on boot, so a deploy is just
    // `make deploy`. Dev synchronises instead and never runs them.
    migrationsRun: !env.DB_SYNCHRONIZE,
    extra: { max: 10, connectionTimeoutMillis: 5_000, statement_timeout: 60_000 },
  };
}

