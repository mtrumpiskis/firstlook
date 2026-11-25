import { DigestService } from './digest.service.js';

vi.mock('node:timers/promises', () => ({ setTimeout: () => Promise.resolve() }));

type Row = { id: string; email: string; mailToken: string | null; confirmSentAt: Date | null; confirmedAt: Date | null; unsubscribedAt: Date | null; regions: string[]; families: string[] };

const row = (id: string, extra: Partial<Row> = {}): Row => ({
  id, email: `${id}@example.com`, mailToken: null, confirmSentAt: null, confirmedAt: null, unsubscribedAt: null, regions: [], families: [], ...extra,
});

function service(rows: Row[], { cap = 300, sentLastHour = 0, failFor = new Set<string>() } = {}) {
  let sentThisHour = sentLastHour;
  const repo = {
    findOneBy: vi.fn(async ({ email }: { email: string }) => rows.find((r) => r.email === email) ?? null),
    countBy: vi.fn(async () => sentThisHour),
    update: vi.fn(async (where: { id: string }, set: Partial<Row>) => {
      const r = rows.find((x) => x.id === where.id)!;
      if ('confirmSentAt' in where && (where as { confirmSentAt: unknown }).confirmSentAt !== r.confirmSentAt
        && !(r.confirmSentAt === null && typeof (where as { confirmSentAt: unknown }).confirmSentAt === 'object')) return { affected: 0 };
      if (set.confirmSentAt) sentThisHour++;
      else if ('confirmSentAt' in set) sentThisHour--;
      Object.assign(r, set);
      return { affected: 1 };
    }),
    createQueryBuilder: () => {
      let limit = Infinity;
      const qb = {
        where: () => qb, andWhere: () => qb, orderBy: () => qb,
        limit: (n: number) => { limit = n; return qb; },
        getMany: async () => rows.filter((r) => !r.confirmSentAt && !r.confirmedAt && !r.unsubscribedAt).slice(0, limit),
      };
      return qb;
    },
  };
  const send = vi.fn(async (to: string) => { if (failFor.has(to)) throw new Error('smtp down'); });
  const config = { getOrThrow: (k: string) => ({ CONFIRM_MAX_PER_HOUR: cap, DIGEST_CRON: '5 12 * * *' })[k] };
  const svc = new DigestService({ getRepository: () => repo } as never, { enabled: true, send } as never, {} as never, config as never);
  return { svc, send, rows };
}

describe('DigestService confirmations', () => {
  it('stores the sign-up but sends nothing over the hourly cap', async () => {
    const { svc, send, rows } = service([row('a')], { cap: 1, sentLastHour: 1 });
    expect(await svc.requestConfirmation('a@example.com')).toBe('skipped');
    expect(send).not.toHaveBeenCalled();
    expect(rows[0].confirmSentAt).toBeNull();
  });

  it('retries waiting sign-ups as far as the cap allows, oldest first', async () => {
    const { svc, send, rows } = service([row('a'), row('b'), row('c')], { cap: 2 });
    expect(await svc.retryConfirmations()).toBe(2);
    expect(send.mock.calls.map((c) => c[0])).toEqual(['a@example.com', 'b@example.com']);
    expect(rows[2].confirmSentAt).toBeNull();
  });

  it('releases a failed send so the retry picks it up, and stops at the first failure', async () => {
    const { svc, send, rows } = service([row('a'), row('b')], { failFor: new Set(['a@example.com']) });
    expect(await svc.requestConfirmation('a@example.com')).toBe('skipped');
    expect(rows[0].confirmSentAt).toBeNull();
    expect(await svc.retryConfirmations()).toBe(0);
    expect(send).toHaveBeenCalledTimes(2);
    expect(rows[1].confirmSentAt).toBeNull();
  });

  it('never retries confirmed or unsubscribed addresses', async () => {
    const { svc, send } = service([row('a', { confirmedAt: new Date() }), row('b', { unsubscribedAt: new Date() })]);
    expect(await svc.retryConfirmations()).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });
});
