import { RETIRED_SLUGS, WATCHLIST, WRONG_SOURCES } from './watchlist.js';

describe('watchlist', () => {
  it('never seeds a board listed as wrong', () => {
    const seeded = new Set(WATCHLIST.flatMap((c) => c.sources.map((s) => `${s.kind}:${s.key}`)));
    for (const w of WRONG_SOURCES) expect(seeded.has(`${w.kind}:${w.key}`)).toBe(false);
  });

  it('has unique company slugs and unique boards', () => {
    const slugs = WATCHLIST.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const boards = WATCHLIST.flatMap((c) => c.sources.map((s) => `${s.kind}:${s.key}`));
    expect(new Set(boards).size).toBe(boards.length);
  });

  it('does not seed retired employers', () => {
    const slugs = new Set(WATCHLIST.map((c) => c.slug));
    for (const r of RETIRED_SLUGS) expect(slugs.has(r)).toBe(false);
  });
});
