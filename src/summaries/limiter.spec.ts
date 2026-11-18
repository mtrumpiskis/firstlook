import { Limiter } from './limiter.js';

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => { resolve = r; });
  return { promise, resolve };
};

describe('Limiter', () => {
  it('runs at most `max` tasks at once, in order', async () => {
    const limiter = new Limiter(2, 10);
    const gates = [deferred(), deferred(), deferred()];
    const started: number[] = [];
    const runs = gates.map((g, i) => limiter.run(async () => { started.push(i); await g.promise; return i; })!);
    await Promise.resolve();
    expect(started).toEqual([0, 1]);
    gates[0].resolve();
    await runs[0];
    await Promise.resolve();
    expect(started).toEqual([0, 1, 2]);
    gates[1].resolve(); gates[2].resolve();
    expect(await Promise.all(runs)).toEqual([0, 1, 2]);
    expect(limiter.busy).toEqual({ active: 0, waiting: 0 });
  });

  it('drops droppable work once the queue is full, but queues the rest', async () => {
    const limiter = new Limiter(1, 1);
    const gate = deferred();
    const first = limiter.run(() => gate.promise);
    const queued = limiter.run(async () => 'queued', { drop: true });
    expect(queued).not.toBeNull();
    expect(limiter.run(async () => 'dropped', { drop: true })).toBeNull();
    const backfill = limiter.run(async () => 'kept');
    expect(backfill).not.toBeNull();
    gate.resolve();
    await first;
    expect(await queued).toBe('queued');
    expect(await backfill).toBe('kept');
  });

  it('frees the slot when a task throws', async () => {
    const limiter = new Limiter(1, 0);
    await expect(limiter.run(async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    expect(await limiter.run(async () => 'next', { drop: true })).toBe('next');
  });
});
