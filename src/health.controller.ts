import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

@Controller('health')
export class HealthController {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /** The process is up. Used by the container healthcheck. */
  @Get('live')
  live() {
    return { ok: true };
  }

  /** The process can serve: the database answers. Used by `make smoke`. */
  @Get('ready')
  async ready() {
    try {
      await this.db.query('SELECT 1');
      return { ok: true };
    } catch {
      throw new ServiceUnavailableException('Database unreachable');
    }
  }
}
