import { describe, expect, it } from "vitest";
import {
  cropToAspect,
  resizePixelCropFromHandle,
} from "../src/core/image-crop";

describe("image crop aspect ratio", () => {
  it("centers a 16:9 crop within a wider-than-needed 320 × 200 source", () => {
    const crop = cropToAspect(
      { x: 0, y: 0, width: 1, height: 1 },
      320,
      200,
      16 / 9,
    );
    expect(crop.x).toBe(0);
    expect(crop.y).toBeCloseTo(0.05);
    expect(crop.width).toBe(1);
    expect(crop.height).toBeCloseTo(0.9);
  });

  it("centers a custom square crop without expanding a prior selection", () => {
    const crop = cropToAspect(
      { x: 0.1, y: 0.1, width: 0.8, height: 0.8 },
      320,
      200,
      1,
    );
    expect(crop.x).toBe(0.25);
    expect(crop.y).toBe(0.1);
    expect(crop.width).toBe(0.5);
    expect(crop.height).toBe(0.8);
  });
});

describe("resizing image crop handles", () => {
  it("keeps a selected aspect ratio when resizing from a centered edge", () => {
    const crop = { x: 27, y: 0, width: 266, height: 200 };
    const resized = resizePixelCropFromHandle(
      crop,
      { width: 320, height: 200 },
      { horizontal: 0, vertical: -1 },
      0,
      20,
      4 / 3,
    );

    expect(resized.width / resized.height).toBeCloseTo(4 / 3, 2);
    expect(resized.y + resized.height).toBe(crop.y + crop.height);
    expect(resized.x + resized.width / 2).toBeCloseTo(crop.x + crop.width / 2);
    expect(resized.height).toBeLessThan(crop.height);
  });

  it("resizes a free edge without changing the opposite edge or other dimension", () => {
    const crop = { x: 30, y: 20, width: 100, height: 80 };
    const resized = resizePixelCropFromHandle(
      crop,
      { width: 320, height: 200 },
      { horizontal: -1, vertical: 0 },
      -10,
      0,
    );

    expect(resized).toEqual({ x: 20, y: 20, width: 110, height: 80 });
  });
});
