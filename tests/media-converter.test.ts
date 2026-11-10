import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertConversionTracks,
  probeMedia,
  startMediaConversion,
} from "../src/media/media-converter";

class LocalWorker {
  static instances: LocalWorker[] = [];
  onmessage?: (event: { data: unknown }) => void;
  onerror?: () => void;
  terminated = false;
  constructor() {
    LocalWorker.instances.push(this);
  }
  postMessage() {}
  terminate() {
    this.terminated = true;
  }
}
afterEach(() => {
  vi.unstubAllGlobals();
  LocalWorker.instances = [];
});

describe("converter worker lifecycle", () => {
  for (const kind of ["probe", "conversion"] as const) {
    it(`settles cancelled ${kind} without waiting for a worker response`, async () => {
      vi.stubGlobal("Worker", LocalWorker);
      const file = {} as File;
      const job =
        kind === "probe"
          ? probeMedia(file)
          : startMediaConversion(
              file,
              {
                id: "wav-pcm-s16",
                label: "WAV",
                extension: "wav",
                mime: "audio/wav",
                track: "audio",
              },
              () => {},
            );
      const settled = job.promise.catch((error) => error);
      job.cancel();
      expect(LocalWorker.instances[0].terminated).toBe(true);
      await expect(settled).resolves.toMatchObject({ name: "AbortError" });
    });
  }
});

describe("conversion track preservation", () => {
  it("rejects video conversion that silently drops source audio or picture", () => {
    for (const utilizedTracks of [[{ type: "video" }], [{ type: "audio" }]]) {
      expect(() =>
        assertConversionTracks(
          { isValid: true, utilizedTracks },
          "video",
          true,
        ),
      ).toThrow(/track/i);
    }
  });
  it("permits intentional audio-only extraction and silent video sources", () => {
    expect(() =>
      assertConversionTracks(
        { isValid: true, utilizedTracks: [{ type: "audio" }] },
        "audio",
        true,
      ),
    ).not.toThrow();
    expect(() =>
      assertConversionTracks(
        { isValid: true, utilizedTracks: [{ type: "video" }] },
        "video",
        false,
      ),
    ).not.toThrow();
  });
});
