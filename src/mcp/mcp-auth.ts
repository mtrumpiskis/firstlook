import { timingSafeEqual } from 'node:crypto';
import { ForbiddenException } from '@nestjs/common';
import type { McpContext } from '@nestjs/mcp';
import type { NextFunction, Request, Response } from 'express';
import type { DataSource } from 'typeorm';
import { IsNull } from 'typeorm';
import { ApiKey } from '../entities/index.js';
import { sha256 } from '../jobs/jobs.service.js';

export type McpCaller = { role: 'admin' } | { role: 'agency'; agencyName: string; keyId: string };

type WithCaller = Request & { firstlookCaller?: McpCaller };

function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Bearer-key auth in front of /mcp. The admin key comes from ADMIN_MCP_KEY;
 * agency keys are stored hashed in api_keys. No key, no access: there is no
 * anonymous MCP.
 */
export function mcpAuthMiddleware(db: DataSource, adminKey: string | undefined) {
  return async (req: WithCaller, res: Response, next: NextFunction) => {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (token && adminKey && sameSecret(token, adminKey)) {
      req.firstlookCaller = { role: 'admin' };
      return next();
    }
    if (token.length >= 24) {
      const key = await db.getRepository(ApiKey).findOne({ where: { keyHash: sha256(token), revokedAt: IsNull() } });
      if (key) {
        req.firstlookCaller = { role: 'agency', agencyName: key.agencyName, keyId: key.id };
        return next();
      }
    }
    res.status(401).setHeader('WWW-Authenticate', 'Bearer').json({ error: 'A valid firstlook API key is required' });
  };
}

export function callerOf(ctx: McpContext): McpCaller | undefined {
  return (ctx.request as WithCaller | undefined)?.firstlookCaller;
}

export function requireAdmin(ctx: McpContext): void {
  if (callerOf(ctx)?.role !== 'admin') throw new ForbiddenException('This tool needs the admin key');
}

export function requireCaller(ctx: McpContext): McpCaller {
  const caller = callerOf(ctx);
  if (!caller) throw new ForbiddenException('A valid firstlook API key is required');
  return caller;
}
