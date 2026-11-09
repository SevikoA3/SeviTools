export type SequentialCanvasFrame<TCanvas> = {
  canvas: TCanvas;
  timestamp: number;
  duration: number;
};

/** Keeps one decoder iterator advancing in timestamp order, restarting after backward seeks. */
export class SequentialCanvasCursor<TCanvas> {
  private iterator?: AsyncIterator<SequentialCanvasFrame<TCanvas>>;
  private current?: SequentialCanvasFrame<TCanvas>;
  private lastTime?: number;

  constructor(
    private readonly createIterator: (
      start: number,
    ) => AsyncIterator<SequentialCanvasFrame<TCanvas>>,
  ) {}

  async get(time: number, rewindTolerance = 0) {
    if (this.lastTime !== undefined && time < this.lastTime - rewindTolerance)
      await this.reset();
    this.lastTime = time;
    this.iterator ??= this.createIterator(time);
    while (
      !this.current ||
      time >= this.current.timestamp + Math.max(this.current.duration, 1 / 120)
    ) {
      const next = await this.iterator.next();
      if (next.done || !next.value) break;
      this.current = next.value;
    }
    return this.current?.canvas;
  }

  async reset() {
    const iterator = this.iterator;
    this.iterator = undefined;
    this.current = undefined;
    this.lastTime = undefined;
    await iterator?.return?.();
  }
}
