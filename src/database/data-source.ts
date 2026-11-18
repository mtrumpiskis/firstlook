import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { dataSourceOptions } from './options.js';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required for database migrations`);
  return value;
}

// The TypeORM CLI entry (`npm run migration:*`, against the compiled dist/).
// It never synchronises: production schema changes are reviewable migrations.
export default new DataSource(
  dataSourceOptions({
    DB_HOST: required('DB_HOST'),
    DB_PORT: Number(required('DB_PORT')),
    DB_NAME: required('DB_NAME'),
    DB_USERNAME: required('DB_USERNAME'),
    DB_PASSWORD: required('DB_PASSWORD'),
    DB_SYNCHRONIZE: false,
  }),
);
