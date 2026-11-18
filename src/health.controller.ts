import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

/** Polled by the container healthcheck and `make smoke`: never rate-limited. */
@SkipThrottle()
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
