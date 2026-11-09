import { describe, expect, it } from "vitest";
import { cropToAspect } from "../src/core/image-crop";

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
