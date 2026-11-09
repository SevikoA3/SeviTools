import { describe, expect, it } from "vitest";
import type { Project } from "../src/core/project";
import {
  createProject,
  makeClip,
  editClip,
  splitClip,
  removeClip,
  unlinkClip,
  historyPush,
  historyUndo,
  historyRedo,
  duration,
  gainAt,
  sourceTime,
  transformPoint,
  mixBlock,
} from "../src/core/project";

describe("nondestructive project and linked tracks", () => {
  it("refuses a split at 24 clips and a linked split when only one slot remains without mutation", () => {
    const clips = Array.from({ length: 24 }, (_, i) => ({
      ...makeClip("a", "audio", 30),
      id: String(i),
    }));
    const full = { ...createProject("audio"), clips };
    expect(splitClip(full, "0", 5)).toBe(full);
    expect(full.clips).toHaveLength(24);
    const linked = {
      ...full,
      clips: clips
        .slice(0, 23)
        .map((c, i) => (i < 2 ? { ...c, link: "pair" } : c)),
    };
    expect(splitClip(linked, "0", 5)).toBe(linked);
    expect(linked.clips).toHaveLength(23);
    const single = splitClip(linked, "2", 5);
    expect(single.clips).toHaveLength(24);
  });
  it("keeps source in/out separate from the timeline start", () => {
    const c = { ...makeClip("a", "audio", 20), start: 5, in: 3, out: 10 };
    expect(sourceTime(c, 5)).toBe(3);
    expect(sourceTime(c, 11.9)).toBeCloseTo(9.9);
    expect(sourceTime(c, 12)).toBeNull();
    expect(duration({ ...createProject("audio"), clips: [c] })).toBe(12);
  });
  it("moves linked source audio with video, then deletes only audio after unlink", () => {
    const video = { ...makeClip("a", "video", 20), id: "v", link: "g" };
    const audio = { ...makeClip("a", "audio", 20), id: "a", link: "g" };
    let p: Project = { ...createProject("video"), clips: [video, audio] };
    p = editClip(p, "v", { start: 5, in: 2, out: 15 });
    expect(p.clips[1]).toMatchObject({ start: 5, in: 2, out: 15 });
    p = unlinkClip(p, "v");
    p = editClip(p, "a", { start: 12 });
    expect(p.clips[0].start).toBe(5);
    p = removeClip(p, "a");
    expect(p.clips.map((c) => c.id)).toEqual(["v"]);
  });
  it("splits linked video/audio at the same source position without duplicated audio", () => {
    const v = {
      ...makeClip("s", "video", 20),
      id: "v",
      start: 5,
      in: 2,
      out: 16,
      link: "g",
    };
    const a = { ...v, id: "a", kind: "audio" as const };
    const p = splitClip({ ...createProject("video"), clips: [v, a] }, "v", 12);
    expect(
      p.clips
        .filter((c) => c.kind === "audio")
        .map((c) => [c.start, c.in, c.out]),
    ).toEqual([
      [5, 2, 9],
      [12, 9, 16],
    ]);
    expect(
      p.clips.filter((c) => sourceTime(c, 12) !== null && c.kind === "audio"),
    ).toHaveLength(1);
  });
  it("undoes/ redoes without mutating the source project; new edits discard redo", () => {
    const p = createProject("image");
    const h = historyPush(
      { past: [], present: p, future: [] },
      { ...p, width: 320 },
    );
    expect(p.width).toBe(1280);
    expect(historyUndo(h).present.width).toBe(1280);
    expect(historyRedo(historyUndo(h)).present.width).toBe(320);
    expect(historyPush(historyUndo(h), { ...p, width: 640 }).future).toEqual(
      [],
    );
  });
});

describe("shared pixel and audio mathematics", () => {
  it("rotates 13.7 degrees clockwise about the clip center in project pixels", () => {
    // Independently calculated: center (60,45), rotated point (110,45).
    expect(
      transformPoint(
        { x: 10, y: 20, width: 100, height: 50, rotation: 13.7 },
        100,
        25,
      ),
    ).toEqual(
      expect.objectContaining({
        x: expect.closeTo(108.577456, 5),
        y: expect.closeTo(56.841907, 5),
      }),
    );
  });
  it("evaluates gain, mute and fades at clip-local timeline time", () => {
    const c = {
      ...makeClip("a", "audio", 10),
      start: 5,
      gain: 0.5,
      fadeIn: 2,
      fadeOut: 2,
    };
    expect(gainAt(c, 5)).toBe(0);
    expect(gainAt(c, 6)).toBe(0.25);
    expect(gainAt(c, 10)).toBe(0.5);
    expect(gainAt(c, 14)).toBe(0.25);
    expect(gainAt({ ...c, muted: true }, 10)).toBe(0);
  });
  it("mixes audio at 5s and voiceover at 12s, including overlap and source trim", () => {
    const a = { ...makeClip("a", "audio", 20), start: 5, gain: 0.25 };
    const b = {
      ...makeClip("b", "audio", 4),
      start: 12,
      gain: 0.5,
      in: 1,
      out: 4,
    };
    const pcm = {
      a: { rate: 4, channels: [new Float32Array(80).fill(1)] },
      b: { rate: 4, channels: [new Float32Array(16).fill(0.5)] },
    };
    expect(Array.from(mixBlock([a, b], pcm, 11.5, 8, 4, 1))).toEqual([
      0.25, 0.25, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5,
    ]);
    expect(Array.from(mixBlock([a, b], pcm, 4, 4, 4, 1))).toEqual([0, 0, 0, 0]);
  });
});
