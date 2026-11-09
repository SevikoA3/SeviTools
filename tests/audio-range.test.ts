import { describe, expect, it } from "vitest";
import { applyAudioRange } from "../src/core/audio-range";
import {
  createProject,
  makeClip,
  MAX_CLIPS,
  type Project,
} from "../src/core/project";

function fixture() {
  const clip = {
    ...makeClip("voice", "audio", 12),
    id: "voice-clip",
    start: 5,
    in: 2,
    out: 10,
    track: 1,
    gain: 0.7,
    fadeIn: 1,
    fadeOut: 2,
    pitchSemitones: -7,
    pitchCents: 25,
  };
  const other = { ...makeClip("music", "audio", 15), track: 2 };
  const project: Project = {
    ...createProject("audio"),
    clips: [clip, other],
  };
  return { project, clip, other };
}

describe("audio range edits", () => {
  it("keeps the selected source interval at the clip's timeline position without changing other tracks", () => {
    const { project, clip, other } = fixture();
    const result = applyAudioRange(project, clip.id, 4, 7, "keep");
    expect(result.clips[0]).toMatchObject({
      id: clip.id,
      assetId: "voice",
      start: 5,
      in: 4,
      out: 7,
      gain: 0.7,
      track: 1,
      pitchSemitones: -7,
      pitchCents: 25,
    });
    expect(result.clips[1]).toBe(other);
    expect(project.clips[0]).toBe(clip);
    expect(clip.in).toBe(2);
  });

  it("deletes a middle interval and closes only that clip's gap while retaining its outer fades", () => {
    const { project, clip, other } = fixture();
    const result = applyAudioRange(project, clip.id, 4, 7, "delete");
    expect(result.clips).toHaveLength(3);
    const [left, right] = result.clips;
    expect(left).toMatchObject({
      id: clip.id,
      start: 5,
      in: 2,
      out: 4,
      fadeIn: 1,
      fadeOut: 0,
      pitchSemitones: -7,
      pitchCents: 25,
      gain: 0.7,
      track: 1,
    });
    expect(right).toMatchObject({
      start: 7,
      in: 7,
      out: 10,
      fadeIn: 0,
      fadeOut: 2,
      pitchSemitones: -7,
      pitchCents: 25,
      gain: 0.7,
      track: 1,
    });
    expect(right.id).not.toBe(left.id);
    expect(result.clips[2]).toBe(other);
    const repeated = applyAudioRange(result, right.id, 8, 9, "delete");
    expect(
      repeated.clips.slice(1, 3).map((c) => [c.start, c.in, c.out]),
    ).toEqual([
      [7, 7, 8],
      [8, 9, 10],
    ]);
    expect(repeated.clips.at(-1)).toBe(other);
  });

  it("deletes a head, tail, or whole selected clip without removing unrelated clips", () => {
    const { project, clip, other } = fixture();
    expect(
      applyAudioRange(project, clip.id, 2, 4, "delete").clips[0],
    ).toMatchObject({ start: 5, in: 4, out: 10, fadeIn: 0 });
    expect(
      applyAudioRange(project, clip.id, 8, 10, "delete").clips[0],
    ).toMatchObject({ start: 5, in: 2, out: 8, fadeOut: 0 });
    expect(applyAudioRange(project, clip.id, 2, 10, "delete").clips).toEqual([
      other,
    ]);
  });

  it("rejects invalid intervals, non-audio clips and middle deletion beyond the clip limit", () => {
    const { project, clip } = fixture();
    for (const [start, end] of [
      [4, 4],
      [6, 5],
      [NaN, 5],
      [1, 5],
      [3, 11],
    ])
      expect(applyAudioRange(project, clip.id, start, end, "delete")).toBe(
        project,
      );
    const video = { ...project, clips: [{ ...clip, kind: "video" as const }] };
    expect(applyAudioRange(video, clip.id, 4, 7, "keep")).toBe(video);
    const linked = { ...project, clips: [{ ...clip, link: "video-pair" }] };
    expect(applyAudioRange(linked, clip.id, 4, 7, "delete")).toBe(linked);
    expect(applyAudioRange(project, "missing", 4, 7, "keep")).toBe(project);
    expect(applyAudioRange(project, clip.id, 2, 10, "keep")).toBe(project);
    const full = {
      ...project,
      clips: Array.from({ length: MAX_CLIPS }, (_, i) => ({
        ...clip,
        id: String(i),
      })),
    };
    expect(applyAudioRange(full, "0", 4, 7, "delete")).toBe(full);
    expect(applyAudioRange(full, "0", 2, 4, "delete").clips).toHaveLength(
      MAX_CLIPS,
    );
  });
});
