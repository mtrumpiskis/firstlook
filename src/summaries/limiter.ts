/**
 * At most `max` tasks at once; the rest wait in order. Work a visitor
 * triggered can ask to be dropped instead of queued once `maxQueued` tasks
 * are waiting, so a crawl through thousands of pages cannot pile up
 * thousands of outbound requests.
 */
export class Limiter {
  private active = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(private readonly max: number, private readonly maxQueued: number) {}

  get busy(): { active: number; waiting: number } {
    return { active: this.active, waiting: this.waiting.length };
  }

  /** Runs `task` when a slot is free. Null (and `task` never runs) when `drop` is set and the queue is full. */
  run<T>(task: () => Promise<T>, opts: { drop?: boolean } = {}): Promise<T> | null {
    if (opts.drop && this.active >= this.max && this.waiting.length >= this.maxQueued) return null;
    return this.acquire().then(async () => {
      try {
        return await task();
      } finally {
        this.active--;
        this.waiting.shift()?.();
      }
    });
  }

  private acquire(): Promise<void> {
    if (this.active < this.max) {
      this.active++;
      return Promise.resolve();
    }
    return new Promise((resolve) => this.waiting.push(() => { this.active++; resolve(); }));
  }
}
