import { describe, it, expect } from "vitest";
import {
  snapMove,
  snapTime,
  snapAngle,
  rotatedBounds,
  resizeFromDelta,
  snapResize,
  timelineTargets,
} from "../src/core/snapping";
import { makeClip } from "../src/core/project";
const rect = { x: 2, y: 40, width: 100, height: 50, rotation: 0 };
describe("magnet snapping uses viewport tolerances without altering free edits", () => {
  it("snaps canvas edges/centers only within 8 CSS px equivalent", () => {
    expect(snapMove(rect, 400, 200, [], 8, 8).transform.x).toBe(0);
    expect(snapMove({ ...rect, x: 10 }, 400, 200, [], 8, 8).transform.x).toBe(
      10,
    );
    expect(
      snapMove({ ...rect, x: 146, y: 73 }, 400, 200, [], 8, 8).transform,
    ).toMatchObject({ x: 150, y: 75 });
  });
  it("uses actual rotated bounds at 13.7 degrees and aligns other visible objects", () => {
    const t = { x: 10, y: 20, width: 100, height: 50, rotation: 13.7 };
    const b = rotatedBounds(t);
    expect(b.left).toBeCloseTo(5.5016, 3);
    const result = snapMove(t, 400, 200, [], 8, 8);
    expect(rotatedBounds(result.transform).left).toBeCloseTo(0, 8);
    const result2 = snapMove(
      { ...rect, x: 204 },
      400,
      200,
      [{ ...rect, x: 100 }],
      8,
      8,
    );
    expect(result2.transform.x).toBe(200);
  });
  it("aligns clip start/end to playhead, 0 or other edges while excluding linked partners", () => {
    const selected = {
      ...makeClip("source", "video", 10),
      start: 5,
      link: "g",
    };
    const partner = { ...makeClip("source", "audio", 10), start: 5, link: "g" };
    const other = { ...makeClip("voice", "audio", 4), start: 12 };
    expect(timelineTargets([selected, partner, other], selected, 3)).toEqual([
      0, 3, 12, 16,
    ]);
    expect(
      timelineTargets(
        [selected, { ...partner, link: undefined }, other],
        selected,
        3,
      ),
    ).toEqual([0, 3, 5, 15, 12, 16]);
    expect(snapTime(11.85, 2, [12, 16, 0], 0.2).value).toBe(12);
    expect(snapTime(13.85, 2, [12, 16, 0], 0.2).value).toBe(14);
    expect(snapTime(11.7, 2, [12, 16, 0], 0.2).value).toBe(11.7);
    expect(snapTime(0.08, 2, [0], 0.1).value).toBe(0);
    // At zoom 180 px/s the same 8px tolerance is 0.0444 s.
    expect(snapTime(11.96, 2, [12], 8 / 180).value).toBe(12);
    expect(snapTime(11.95, 2, [12], 8 / 180).value).toBe(11.95);
    expect(snapTime(11.05, 2, [12], 8 / 8).value).toBe(12);
    expect(snapTime(10.95, 0, [12], 8 / 8).value).toBe(10.95);
  });
  it("keeps arbitrary rotation free except within 3 degrees of a 15 degree stop", () => {
    expect(snapAngle(13.7)).toBe(15);
    expect(snapAngle(11)).toBe(11);
    expect(snapAngle(-89)).toBe(-90);
  });
  it("resizes in rotated coordinates without moving the anchored corner", () => {
    const before = { x: 10, y: 20, width: 100, height: 50, rotation: 90 };
    const after = resizeFromDelta(before, -20, 40, false);
    expect(after).toMatchObject({ width: 140, height: 70 });
    expect(after.x).toBeCloseTo(-20);
    expect(after.y).toBeCloseTo(30);
    expect(resizeFromDelta(rect, 20, 0, true)).toMatchObject({
      width: 120,
      height: 60,
    });
  });
  it("snaps the resized edge to the canvas while preserving aspect ratio", () => {
    const t = { x: 0, y: 0, width: 396, height: 198, rotation: 0 };
    const result = snapResize(t, 400, 200, [], 8, 8, true);
    expect(result.transform).toMatchObject({
      width: 400,
      height: 200,
      x: 0,
      y: 0,
    });
  });
});
