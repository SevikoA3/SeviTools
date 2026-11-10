type Sample = { timestamp: number; duration: number; close(): void };

/** Owns one decoded sample; callers must finish drawing before advancing. */
export class SequentialSampleCursor<T extends Sample> {
  private iterator?: AsyncIterator<T>;
  private current?: T;
  private lastTime?: number;

  constructor(
    private readonly createIterator: (start: number) => AsyncIterator<T>,
  ) {}

  async get(time: number) {
    if (this.lastTime !== undefined && time < this.lastTime) await this.reset();
    this.lastTime = time;
    this.iterator ??= this.createIterator(time);
    while (
      !this.current ||
      time >= this.current.timestamp + Math.max(this.current.duration, 1 / 120)
    ) {
      const next = await this.iterator.next();
      if (next.done || !next.value) break;
      this.current?.close();
      this.current = next.value;
    }
    return this.current;
  }

  async reset() {
    this.current?.close();
    this.current = undefined;
    const iterator = this.iterator;
    this.iterator = undefined;
    this.lastTime = undefined;
    await iterator?.return?.();
  }
}
