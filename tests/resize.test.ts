import { describe, expect, it } from "vitest";
import { resizeFromDelta, snapResize, coversFrame } from "../src/core/snapping";
import { transformPoint } from "../src/core/project";

const t = { x: 50, y: 40, width: 200, height: 100, rotation: 0 };
const cases = [
  ["nw", -20, -10, 30, 30, 220, 110, 1, 1],
  ["n", 0, -10, 50, 30, 200, 110, 0.5, 1],
  ["ne", 20, -10, 50, 30, 220, 110, 0, 1],
  ["e", 20, 0, 50, 40, 220, 100, 0, 0.5],
  ["se", 20, 10, 50, 40, 220, 110, 0, 0],
  ["s", 0, 10, 50, 40, 200, 110, 0.5, 0],
  ["sw", -20, 10, 30, 40, 220, 110, 1, 0],
  ["w", -20, 0, 30, 40, 220, 100, 1, 0.5],
] as const;
describe("eight directional resize handles", () => {
  it.each(cases)(
    "%s supports a fixed center without losing ratio at arbitrary rotation",
    (handle, dx, dy) => {
      const a = (13.7 * Math.PI) / 180,
        before = { ...t, rotation: 13.7 };
      const after = resizeFromDelta(
        before,
        dx * Math.cos(a) - dy * Math.sin(a),
        dx * Math.sin(a) + dy * Math.cos(a),
        true,
        handle,
        true,
      );
      expect(after.width).toBeCloseTo(240);
      expect(after.height).toBeCloseTo(120);
      expect(after.x + after.width / 2).toBeCloseTo(150, 9);
      expect(after.y + after.height / 2).toBeCloseTo(90, 9);
    },
  );
  it("snaps a tilted edge to the limiting frame corner, not its bounding box", () => {
    // A centered 2:1 rectangle at 30° needs h=100+50√3 to cover a 200×100 frame.
    const h = 100 + 50 * Math.sqrt(3),
      before = {
        x: 100 - (2 * h - 4) / 2,
        y: 50 - (h - 2) / 2,
        width: 2 * h - 4,
        height: h - 2,
        rotation: 30,
      };
    const result = snapResize(before, 200, 100, [], 8, 8, true, "se", true);
    expect(result.transform.height).toBeCloseTo(h, 8);
    expect(result.transform.width).toBeCloseTo(2 * h, 8);
    expect(result.transform.x + result.transform.width / 2).toBeCloseTo(100, 9);
    expect(result.transform.y + result.transform.height / 2).toBeCloseTo(50, 9);
    expect(result.contacts.length).toBeGreaterThan(0);
    expect(coversFrame(result.transform, 200, 100)).toBe(true);
    expect(coversFrame(before, 200, 100)).toBe(false);
  });
  it("does not claim coverage from an axis-aligned bounding box or snap distant edges", () => {
    const before = { x: 0, y: 0, width: 200, height: 100, rotation: 30 };
    expect(coversFrame(before, 200, 100)).toBe(false);
    expect(
      snapResize(before, 200, 100, [], 0.1, 0.1, true, "se", true).contacts,
    ).toEqual([]);
  });
  it("snaps from the center exactly without doubling the correction", () => {
    const result = snapResize(
      { x: 2, y: 1, width: 396, height: 198, rotation: 0 },
      400,
      200,
      [],
      6,
      6,
      true,
      "se",
      true,
    );
    expect(result.transform).toMatchObject({
      x: 0,
      y: 0,
      width: 400,
      height: 200,
    });
    expect(result.guides.length).toBeGreaterThan(0);
  });
  it("does not pull a constrained rotated handle far along the other axis", () => {
    for (const rotation of [13.7, 30, 62, 89])
      for (let x = 0; x < 300; x += 17)
        for (let y = 0; y < 120; y += 13) {
          const before = { x, y, width: 200, height: 100, rotation };
          const result = snapResize(
            before,
            400,
            200,
            [],
            6,
            6,
            true,
            "se",
            true,
          );
          const p = transformPoint(before, 200, 100),
            q = transformPoint(
              result.transform,
              result.transform.width,
              result.transform.height,
            );
          expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeLessThanOrEqual(
            6.000001,
          );
        }
  });
  it.each(cases)(
    "%s changes the dragged edges and keeps the opposite anchor",
    (handle, dx, dy, x, y, width, height) => {
      expect(resizeFromDelta(t, dx, dy, false, handle)).toMatchObject({
        x,
        y,
        width,
        height,
      });
    },
  );
  it.each(cases)(
    "%s keeps its opposite anchor under 13.7 degree rotation",
    (handle, dx, dy, _x, _y, width, height, ax, ay) => {
      const angle = (13.7 * Math.PI) / 180,
        before = { ...t, rotation: 13.7 };
      const after = resizeFromDelta(
        before,
        dx * Math.cos(angle) - dy * Math.sin(angle),
        dx * Math.sin(angle) + dy * Math.cos(angle),
        false,
        handle,
      );
      expect(after.width).toBeCloseTo(width);
      expect(after.height).toBeCloseTo(height);
      const anchorBefore = transformPoint(
        before,
        before.width * ax,
        before.height * ay,
      );
      const anchorAfter = transformPoint(
        after,
        after.width * ax,
        after.height * ay,
      );
      expect(anchorAfter.x).toBeCloseTo(anchorBefore.x, 9);
      expect(anchorAfter.y).toBeCloseTo(anchorBefore.y, 9);
    },
  );
  it.each(cases)(
    "%s preserves ratio with a fixed opposite anchor",
    (handle, dx, dy, _x, _y, _w, _h, ax, ay) => {
      const before = { ...t, rotation: 90 };
      const after = resizeFromDelta(before, -dy, dx, true, handle);
      expect(after.width / after.height).toBeCloseTo(2, 10);
      expect(after.width).toBeCloseTo(220);
      const anchorBefore = transformPoint(
        before,
        before.width * ax,
        before.height * ay,
      );
      const anchorAfter = transformPoint(
        after,
        after.width * ax,
        after.height * ay,
      );
      expect(anchorAfter.x).toBeCloseTo(anchorBefore.x, 9);
      expect(anchorAfter.y).toBeCloseTo(anchorBefore.y, 9);
    },
  );
  it("clamps each axis to one pixel without flipping or losing a locked ratio", () => {
    expect(resizeFromDelta(t, 500, 0, false, "w")).toMatchObject({
      x: 249,
      width: 1,
      height: 100,
    });
    const locked = resizeFromDelta(t, 500, 0, true, "w");
    expect(locked.width).toBe(2);
    expect(locked.height).toBe(1);
  });
  it("snaps west and north handles while keeping opposite edges fixed", () => {
    expect(
      snapResize({ ...t, x: 3, width: 247 }, 400, 200, [], 8, 8, false, "w")
        .transform,
    ).toMatchObject({ x: 0, width: 250, y: 40, height: 100 });
    expect(
      snapResize({ ...t, y: 3, height: 137 }, 400, 200, [], 8, 8, false, "n")
        .transform,
    ).toMatchObject({ y: 0, height: 140, x: 50, width: 200 });
  });
  it("does not snap a side handle along an axis it cannot change", () => {
    const before = { ...t, x: 40, y: 3, width: 100, height: 100 };
    const result = snapResize(before, 400, 200, [], 8, 8, false, "e");
    expect(result.transform).toEqual(before);
    expect(result.guides).toEqual([]);
  });
  it("snaps a rotated west handle on its actual movement axis and preserves ratio", () => {
    const before = { x: 100, y: 3, width: 100, height: 50, rotation: 90 };
    // West midpoint is (150,-22); closest target is y=0, outside this tolerance.
    expect(snapResize(before, 400, 200, [], 8, 8, true, "w").transform).toEqual(
      before,
    );
    const near = { ...before, y: 28 }; // West midpoint y=3, east midpoint y=103.
    const after = snapResize(near, 400, 200, [], 8, 8, true, "w");
    const west = transformPoint(after.transform, 0, after.transform.height / 2);
    expect(west.y).toBeCloseTo(0);
    expect(after.transform.width / after.transform.height).toBeCloseTo(2);
    expect(after.guides).toEqual([{ axis: "y", value: 0 }]);
  });
});
