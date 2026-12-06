import { describe, expect, it } from "vitest";
import {
  addTrack,
  appendClips,
  createProject,
  editClip,
  editTrack,
  historyPush,
  historyRedo,
  historyUndo,
  makeClip,
  mixBlock,
  normalizeTracks,
  splitClip,
  tracksFor,
  unlinkClip,
  type Project,
} from "../src/core/project";
import { originalExport } from "../src/core/export-settings";
import { visualClips } from "../src/core/render";

describe("real timeline tracks", () => {
  it("imports linked media into free matching tracks; split stays in the same track", () => {
    const video = { ...makeClip("s", "video", 10), id: "v", link: "pair" };
    const audio = { ...makeClip("s", "audio", 10), id: "a", link: "pair" };
    let project = appendClips(createProject("video"), [video, audio]);

    expect(project.clips.map((clip) => clip.track)).toEqual([1, 1]);
    project = appendClips(project, [
      { ...video, id: "v2", link: "pair2" },
      { ...audio, id: "a2", link: "pair2" },
    ]);
    expect(project.clips.map((clip) => clip.track)).toEqual([1, 1, 2, 2]);

    const split = splitClip(project, "v", 5);
    expect(
      split.clips
        .filter((clip) => clip.assetId === "s")
        .map((clip) => clip.track),
    ).toEqual([1, 1, 1, 1, 2, 2]);
    expect(
      tracksFor(split)
        .filter((track) => track.kind === "audio")
        .map((track) => track.number),
    ).toEqual([1, 2]);
  });

  it("moves linked tracks by the same number delta and clamps the whole pair at A1/V1", () => {
    const video = {
      ...makeClip("s", "video", 10),
      id: "v",
      link: "g",
      track: 2,
    };
    const audio = {
      ...makeClip("s", "audio", 10),
      id: "a",
      link: "g",
      track: 1,
    };
    const project = { ...createProject("video"), clips: [video, audio] };
    const moved = editClip(project, "v", { track: 3, start: 5 });

    expect(moved.clips.map((clip) => [clip.track, clip.start])).toEqual([
      [3, 5],
      [2, 5],
    ]);
    expect(
      tracksFor(moved)
        .filter((track) => track.kind === "video")
        .map((track) => track.number),
    ).toEqual([1, 2, 3]);
    expect(editClip(moved, "v", { track: 1 }).clips.map((clip) => clip.track))
      .toEqual([2, 1]);

    const unlinked = editClip(unlinkClip(moved, "v"), "a", { track: 4 });
    expect(unlinked.clips.map((clip) => clip.track)).toEqual([3, 4]);
    expect(project.clips.map((clip) => clip.track)).toEqual([2, 1]);
  });

  it("adds empty tracks, preserves mixer settings and undoes a drag plus auto-created tracks in one step", () => {
    let project = addTrack(createProject("audio"), "audio");
    expect(tracksFor(project).map((track) => [track.kind, track.number])).toEqual([
      ["audio", 1],
      ["audio", 2],
    ]);

    project = appendClips(project, [
      { ...makeClip("s", "audio", 10), id: "a" },
    ]);
    project = editTrack(project, "audio", 1, { gain: 0.5, muted: true });
    const next = editClip(project, "a", { track: 3, start: 5 });
    const history = historyPush(
      { past: [], present: project, future: [] },
      next,
    );

    expect(historyUndo(history).present).toEqual(project);
    expect(historyRedo(historyUndo(history)).present).toEqual(next);
    expect(tracksFor(next).find((track) => track.number === 1)).toMatchObject({
      gain: 0.5,
      muted: true,
    });
  });

  it("restores legacy per-clip rows without changing source timing or existing track mixer settings", () => {
    const project = {
      ...createProject("video"),
      tracks: undefined,
      clips: [
        { ...makeClip("s", "video", 10), id: "v" },
        { ...makeClip("s", "audio", 10), id: "a" },
        { ...makeClip("t", "audio", 3), id: "voice", start: 5 },
      ],
    };
    const migrated = normalizeTracks(project);

    expect(
      migrated.clips.map((clip) => [clip.id, clip.track, clip.start]),
    ).toEqual([
      ["v", 1, 0],
      ["a", 1, 0],
      ["voice", 2, 5],
    ]);
    expect(
      normalizeTracks(editTrack(migrated, "audio", 2, { gain: 0.25 })).tracks,
    ).toContainEqual(
      expect.objectContaining({ kind: "audio", number: 2, gain: 0.25 }),
    );
  });

  it("applies track gain and mute after clip gain/fade in shared preview/export mixing", () => {
    const clips = [
      { ...makeClip("a", "audio", 2), track: 1, gain: 0.5 },
      { ...makeClip("b", "audio", 2), track: 2 },
    ];
    const pcm = {
      a: { rate: 4, channels: [new Float32Array(8).fill(0.8)] },
      b: { rate: 4, channels: [new Float32Array(8).fill(0.2)] },
    };
    let project: Project = { ...createProject("audio"), clips };
    project = editTrack(project, "audio", 1, { gain: 0.5 });

    expect(
      Array.from(mixBlock(project.clips, pcm, 0, 2, 4, 1, project.tracks)),
    ).toEqual([expect.closeTo(0.4, 6), expect.closeTo(0.4, 6)]);
    project = editTrack(project, "audio", 2, { muted: true });
    expect(
      Array.from(mixBlock(project.clips, pcm, 0, 2, 4, 1, project.tracks)),
    ).toEqual([expect.closeTo(0.2, 6), expect.closeTo(0.2, 6)]);
    project = editTrack(project, "audio", 1, { muted: true });
    expect(
      Array.from(mixBlock(project.clips, pcm, 0, 2, 4, 1, project.tracks)),
    ).toEqual([0, 0]);
  });

  it("composites higher video tracks last, and excludes disabled tracks from pixels", () => {
    const project = {
      ...createProject("video"),
      clips: [
        { ...makeClip("top", "video", 5), track: 3 },
        { ...makeClip("bottom", "video", 5), track: 1 },
      ],
    };

    expect(visualClips(project, 1).map((clip) => clip.assetId)).toEqual([
      "bottom",
      "top",
    ]);
    expect(
      visualClips(editTrack(project, "video", 3, { muted: true }), 1).map(
        (clip) => clip.assetId,
      ),
    ).toEqual(["bottom"]);
  });

  it("cannot byte-copy source media when its track gain or mute changed", () => {
    const asset = {
      id: "s",
      name: "s.mp4",
      kind: "video" as const,
      file: new File([], "s.mp4", { type: "video/mp4" }),
      width: 320,
      height: 180,
      duration: 5,
      hasAudio: true,
      videoBitrate: 4000000,
    };
    const project = {
      ...createProject("video"),
      width: 320,
      height: 180,
      clips: [makeClip("s", "video", 5, 320, 180), makeClip("s", "audio", 5)],
    };

    expect(originalExport(project, [asset], "mp4", 4000000, 1)).toBe(asset);
    expect(
      originalExport(editTrack(project, "audio", 1, { gain: 0.5 }), [asset], "mp4", 4000000, 1),
    ).toBeUndefined();
    expect(
      originalExport(editTrack(project, "video", 1, { muted: true }), [asset], "mp4", 4000000, 1),
    ).toBeUndefined();
  });
});
