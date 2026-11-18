import { SummariesService } from './summaries.service.js';

const stored = { summary: { overview: 'x' }, model: 'm', createdAt: new Date('2026-11-01T00:00:00Z') };

function service(ref: unknown) {
  const findOne = vi.fn().mockResolvedValue(stored);
  const db = { getRepository: () => ({ findOne }) };
  const descriptions = { ref: vi.fn().mockResolvedValue(ref) };
  const config = { get: (k: string) => ({ OPENAI_API_KEY: undefined, SUMMARY_MODEL: 'm', SUMMARY_MAX_PER_HOUR: 60, SUMMARY_BACKFILL_PER_RUN: 0 })[k] };
  return { svc: new SummariesService(db as never, descriptions as never, config as never), findOne };
}

describe('SummariesService.forJob', () => {
  it('serves nothing for a hidden or missing job, even with a summary stored', async () => {
    const { svc, findOne } = service(null);
    expect(await svc.forJob('a')).toBeNull();
    expect(findOne).not.toHaveBeenCalled();
  });

  it('serves a stored summary for a closed job but never makes a new one', async () => {
    const closed = { id: 'a', closed: true };
    expect((await service(closed).svc.forJob('a'))?.status).toBe('ready');
    const { svc, findOne } = service(closed);
    findOne.mockResolvedValue(null);
    expect(await svc.forJob('a')).toEqual({ status: 'unavailable', reason: 'closed' });
  });
});
