import { describe, it, expect, vi } from "vitest";
import { availableFormats } from "../src/media/export";
import * as aacEncoder from "../src/media/aac-encoder";
import { createProject, makeClip, type Asset } from "../src/core/project";
import { sourceFormat, originalExport } from "../src/core/export-settings";
const image: Asset = {
  id: "img",
  name: "source.jpeg",
  file: new File(["source"], "source.jpeg", { type: "image/jpeg" }),
  kind: "image",
  width: 321,
  height: 181,
  duration: 1,
  hasAudio: false,
};
const video: Asset = {
  ...image,
  id: "vid",
  name: "source.mp4",
  file: new File(["source"], "source.mp4", { type: "video/mp4" }),
  kind: "video",
  width: 320,
  height: 180,
  duration: 18,
  hasAudio: true,
  videoBitrate: 123456,
};
function project(a: Asset) {
  return {
    ...createProject(a.kind),
    width: a.width,
    height: a.height,
    clips: [
      makeClip(a.id, a.kind, a.duration, a.width, a.height),
      ...(a.hasAudio ? [makeClip(a.id, "audio", a.duration)] : []),
    ],
  };
}
describe("source-preserving export", () => {
  it("maps actual source MIME and never guesses an unsupported format as WebM", () => {
    expect(sourceFormat(image)).toBe("image/jpeg");
    expect(sourceFormat(video)).toBe("mp4");
    expect(sourceFormat({ ...video, sourceMime: "video/quicktime" })).toBe(
      "video/quicktime",
    );
  });
  it("only returns original image for unchanged pixels, format and compression settings", () => {
    const p = project(image);
    expect(originalExport(p, [image], "image/jpeg", 4000000, 1)).toBe(image);
    expect(
      originalExport(p, [image], "image/jpeg", 4000000, 0.9),
    ).toBeUndefined();
    expect(originalExport(p, [image], "image/png", 4000000, 1)).toBeUndefined();
    for (const patch of [
      { width: 320 },
      { height: 180 },
      { background: "#ffffff" },
    ])
      expect(
        originalExport({ ...p, ...patch }, [image], "image/jpeg", 4000000, 1),
      ).toBeUndefined();
    for (const patch of [
      { transform: { ...p.clips[0].transform, x: 1 } },
      { flipX: true },
      { flipY: true },
      { crop: { x: 0, y: 0, width: 0.9, height: 1 } },
      { start: 1 },
      { in: 0.1 },
      { out: 0.9 },
      { muted: true },
    ])
      expect(
        originalExport(
          { ...p, clips: [{ ...p.clips[0], ...patch }] },
          [image],
          "image/jpeg",
          4000000,
          1,
        ),
      ).toBeUndefined();
  });
  it("does not bypass a trim, transform, audio gain/fade/mute/removal, added clip or changed bitrate", () => {
    const p = project(video);
    expect(originalExport(p, [video], "mp4", 123456, 1)).toBe(video);
    expect(originalExport(p, [video], "mp4", 8000000, 1)).toBeUndefined();
    for (const patch of [
      { gain: 0.5 },
      { pitchSemitones: 1 },
      { pitchCents: -25 },
      { fadeIn: 1 },
      { fadeOut: 1 },
      { muted: true },
      { start: 1 },
      { in: 1 },
      { out: 17 },
    ])
      expect(
        originalExport(
          { ...p, clips: [p.clips[0], { ...p.clips[1], ...patch }] },
          [video],
          "mp4",
          123456,
          1,
        ),
      ).toBeUndefined();
    expect(
      originalExport({ ...p, clips: [p.clips[0]] }, [video], "mp4", 123456, 1),
    ).toBeUndefined();
    expect(
      originalExport(
        { ...p, clips: [...p.clips, p.clips[0]] },
        [video],
        "mp4",
        123456,
        1,
      ),
    ).toBeUndefined();
  });
});

describe("MP4 audio encoding", () => {
  it("still offers WebM when the AAC fallback fails to load", async () => {
    vi.stubGlobal("VideoEncoder", {
      isConfigSupported: async (config: VideoEncoderConfig) => ({
        supported: true,
        config,
      }),
    });
    vi.stubGlobal("AudioEncoder", {
      isConfigSupported: async (config: AudioEncoderConfig) => ({
        supported: config.codec === "opus",
        config,
      }),
    });
    const ensureAac = vi
      .spyOn(aacEncoder, "ensureAacEncoder")
      .mockRejectedValueOnce(new Error("AAC encoder module unavailable"));
    try {
      const formats = await availableFormats(project(video), 4000000);
      expect(formats.map(({ value }) => value)).toEqual(["webm"]);
    } finally {
      ensureAac.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("offers MP4 with audio when native AAC WebCodecs support is absent", async () => {
    vi.stubGlobal("VideoEncoder", {
      isConfigSupported: async (config: VideoEncoderConfig) => ({
        supported: true,
        config,
      }),
    });
    vi.stubGlobal("AudioEncoder", {
      isConfigSupported: async (config: AudioEncoderConfig) => ({
        supported: !config.codec.startsWith("mp4a"),
        config,
      }),
    });
    try {
      const p = project(video);
      const formats = await availableFormats(p, 4000000);
      expect(formats.map((format) => format.value)).toContain("mp4");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
