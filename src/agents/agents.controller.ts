import { Controller, Get, Head, Res } from '@nestjs/common';
import type { Response } from 'express';
import { API_CATALOG_PROFILE, apiCatalog, LLMS_TXT, mcpServerCard } from './agents.js';

const CACHE = 'public, max-age=3600';

/** /llms.txt and the /.well-known files agents look for. Content in agents.ts. */
@Controller()
export class AgentsController {
  @Get('llms.txt')
  llms(@Res() res: Response) {
    res.type('text/markdown; charset=utf-8').set('cache-control', CACHE).send(LLMS_TXT);
  }

  @Get(['.well-known/mcp', '.well-known/mcp.json'])
  mcp(@Res() res: Response) {
    res.set('cache-control', CACHE).set('access-control-allow-origin', '*').json(mcpServerCard());
  }

  @Get('.well-known/api-catalog')
  catalog(@Res() res: Response) {
    this.catalogHeaders(res).send(JSON.stringify(apiCatalog()));
  }

  @Head('.well-known/api-catalog')
  catalogHead(@Res() res: Response) {
    this.catalogHeaders(res).end();
  }

  private catalogHeaders(res: Response) {
    return res
      .type(`application/linkset+json; profile="${API_CATALOG_PROFILE}"`)
      .set('cache-control', CACHE)
      .set('access-control-allow-origin', '*')
      .set('link', `</.well-known/api-catalog>; rel="api-catalog"`);
  }
}
