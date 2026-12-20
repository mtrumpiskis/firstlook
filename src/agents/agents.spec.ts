import { describe, expect, it } from 'vitest';
import { wantsHtml404 } from '../site/not-found.filter.js';
import { apiCatalog, LLMS_TXT, mcpServerCard } from './agents.js';

describe('agent files', () => {
  it('llms.txt starts with the H1 and summary the format expects', () => {
    expect(LLMS_TXT.startsWith('# firstlook\n\n> ')).toBe(true);
  });

  it('the MCP card admits a key is needed and lists no admin tools', () => {
    const card = mcpServerCard();
    expect(card.authentication.required).toBe(true);
    expect(card.tools.some((t) => t.name.startsWith('admin_'))).toBe(false);
  });

  it('the API catalog is a linkset with items', () => {
    const [first] = apiCatalog().linkset;
    expect(first.item?.length).toBeGreaterThan(0);
  });
});

describe('wantsHtml404', () => {
  it('serves the page to browsers on site paths', () => {
    expect(wantsHtml404('GET', '/nope', 'text/html,application/xhtml+xml')).toBe(true);
  });
  it('keeps JSON for machine paths, other methods and non-HTML clients', () => {
    expect(wantsHtml404('GET', '/api/jobs/x', 'text/html')).toBe(false);
    expect(wantsHtml404('GET', '/.well-known/ard.json', 'text/html')).toBe(false);
    expect(wantsHtml404('POST', '/nope', 'text/html')).toBe(false);
    expect(wantsHtml404('GET', '/nope', 'application/json')).toBe(false);
  });
});
