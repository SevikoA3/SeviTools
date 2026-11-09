import { describe, expect, it } from "vitest";
import { SequentialCanvasCursor } from "../src/media/sequential-canvas";

const frame = (canvas: string, timestamp: number, duration = 0.1) => ({
  canvas,
  timestamp,
  duration,
});

describe("SequentialCanvasCursor", () => {
  it("reuses the current frame until its duration ends", async () => {
    let reads = 0;
    const cursor = new SequentialCanvasCursor<string>(() => {
      const frames = [frame("first", 0), frame("second", 0.1)];
      return {
        next: async () => ({ value: frames[reads++], done: false }),
      };
    });

    await expect(cursor.get(0)).resolves.toBe("first");
    await expect(cursor.get(0.05)).resolves.toBe("first");
    expect(reads).toBe(1);
    await expect(cursor.get(0.11)).resolves.toBe("second");
    expect(reads).toBe(2);
  });

  it("restarts the iterator when a caller seeks backward past its tolerance", async () => {
    let starts = 0;
    const cursor = new SequentialCanvasCursor<string>(() => {
      starts++;
      let index = 0;
      const frames = [frame("first", 0), frame("second", 0.1)];
      return {
        next: async () => ({ value: frames[index++], done: false }),
      };
    });

    await cursor.get(0.11, 0.05);
    await expect(cursor.get(0.02, 0.05)).resolves.toBe("first");
    expect(starts).toBe(2);
  });
});
