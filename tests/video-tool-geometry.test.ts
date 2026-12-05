import { describe, expect, it } from "vitest";
import {
  clampVideoCrop,
  fitVideoDimensions,
  splitVideoRanges,
} from "../src/core/video-tool-geometry";

describe("video tool geometry", () => {
  it("clamps crop bounds to the source frame", () => {
    expect(
      clampVideoCrop({ x: -12, y: 40, width: 220, height: 100 }, 192, 108),
    ).toEqual({ x: 0, y: 40, width: 192, height: 68 });
  });

  it("fits dimensions inside a preset without changing aspect ratio", () => {
    expect(fitVideoDimensions(1920, 1080, 1280, 720)).toEqual({
      width: 1280,
      height: 720,
    });
    expect(fitVideoDimensions(1920, 1080, 640, 480)).toEqual({
      width: 640,
      height: 360,
    });
  });

  it("splits a duration into contiguous ranges without a zero-length tail", () => {
    expect(splitVideoRanges(10, 4)).toEqual([
      { start: 0, end: 4 },
      { start: 4, end: 8 },
      { start: 8, end: 10 },
    ]);
  });

  it("rejects unsafe crop, size, and split inputs", () => {
    expect(() =>
      clampVideoCrop({ x: 0, y: 0, width: 0, height: 1 }, 10, 10),
    ).toThrow();
    expect(() => fitVideoDimensions(10, 10, 0, 10)).toThrow();
    expect(() => splitVideoRanges(10, Number.NaN)).toThrow();
  });
});
