import { expect, it } from "vitest";
import {
  createProject,
  makeClip,
  historyPush,
  historyUndo,
} from "../src/core/project";
import {
  applyReversedAsset,
  reverseFrameWindows,
  reverseAudioBlock,
} from "../src/core/video-reverse";

it("replaces only the selected linked pair and keeps edits and Undo intact", () => {
  const video = {
    ...makeClip("old", "video", 8),
    id: "v",
    in: 2,
    out: 5,
    start: 4,
    link: "pair",
    track: 2,
  };
  const audio = {
    ...makeClip("old", "audio", 8),
    id: "a",
    in: 2,
    out: 5,
    start: 4,
    link: "pair",
    gain: 0.4,
    muted: true,
    fadeIn: 0.2,
    pitchCents: 23,
  };
  const other = { ...makeClip("old", "audio", 8), id: "other", start: 10 };
  const p = { ...createProject("video"), clips: [video, audio, other] };
  const result = applyReversedAsset(p, "v", "reversed");
  expect(result.clips).toEqual([
    { ...video, assetId: "reversed", in: 0, out: 3 },
    { ...audio, assetId: "reversed", in: 0, out: 3 },
    other,
  ]);
  expect(
    historyUndo(historyPush({ past: [], present: p, future: [] }, result))
      .present,
  ).toBe(p);
  expect(
    applyReversedAsset(
      { ...p, clips: [{ ...video, link: undefined }, other] },
      "v",
      "r",
    ).clips[1],
  ).toBe(other);
});

it("rejects linked timing mismatches instead of overwriting independent edits", () => {
  const v = { ...makeClip("old", "video", 3), link: "pair" };
  const a = { ...makeClip("old", "audio", 2), link: "pair" };
  expect(() =>
    applyReversedAsset({ ...createProject("video"), clips: [v, a] }, v.id, "r"),
  ).toThrow(/linked/i);
});

it("bounds decoded reverse windows while covering the complete trimmed interval", () => {
  const windows = [...reverseFrameWindows(1, 1.105, 1920, 1080)];
  expect(windows.flatMap((w) => w.map((f) => f.index))).toEqual([0, 1, 2, 3]);
  const frames = windows.flat();
  expect(frames[0].source).toBeCloseTo(1.0883333333333);
  expect(frames[3].duration).toBeCloseTo(0.005);
  expect(frames[3].source).toBeCloseTo(1.0025);
  expect(
    windows.every((w) => w.length * 1920 * 1080 * 4 <= 24 * 1024 * 1024),
  ).toBe(true);
  expect(() => [...reverseFrameWindows(0, 181, 2, 2)]).toThrow(/180/);
  expect(() => [...reverseFrameWindows(0, 1, 1922, 1080)]).toThrow(/1080/);
});

it("reverses every stereo sample inside the trim without changing channel order", () => {
  const pcm = {
    rate: 4,
    channels: [
      new Float32Array([0, 1, 2, 3, 4, 5, 6, 7]),
      new Float32Array([10, 11, 12, 13, 14, 15, 16, 17]),
    ],
  };
  expect([...reverseAudioBlock(pcm, 0.5, 1.5, 0, 3)]).toEqual([
    5, 15, 4, 14, 3, 13,
  ]);
  expect([...reverseAudioBlock(pcm, 0.5, 1.5, 3, 1)]).toEqual([2, 12]);
});
