import { expect, it } from "vitest";
import { SequentialSampleCursor } from "../src/media/sequential-sample";

it("holds one decoded sample, closes skipped frames and releases it at completion", async () => {
  const closed: number[] = [];
  const frames = [0, 1, 2].map((timestamp) => ({
    timestamp,
    duration: 1,
    close: () => closed.push(timestamp),
  }));
  let returned = false;
  const cursor = new SequentialSampleCursor(() => {
    let i = 0;
    return {
      next: async () =>
        i < frames.length
          ? { done: false as const, value: frames[i++] }
          : { done: true as const, value: undefined },
      return: async () => {
        returned = true;
        return { done: true as const, value: undefined };
      },
    };
  });
  expect(await cursor.get(0)).toBe(frames[0]);
  expect(await cursor.get(0.5)).toBe(frames[0]);
  expect(await cursor.get(2)).toBe(frames[2]);
  expect(closed).toEqual([0, 1]);
  await cursor.reset();
  expect(closed).toEqual([0, 1, 2]);
  expect(returned).toBe(true);
});

it("restarts after a backward seek and releases the previous decoder", async () => {
  const closed: number[] = [],
    starts: number[] = [];
  const cursor = new SequentialSampleCursor((start) => {
    starts.push(start);
    let done = false;
    return {
      next: async () => {
        if (done) return { done: true as const, value: undefined };
        done = true;
        return {
          done: false as const,
          value: {
            timestamp: start,
            duration: 1,
            close: () => closed.push(start),
          },
        };
      },
    };
  });
  await cursor.get(4);
  expect((await cursor.get(1))?.timestamp).toBe(1);
  expect(starts).toEqual([4, 1]);
  expect(closed).toEqual([4]);
  await cursor.reset();
});
