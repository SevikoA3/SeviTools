import { it, expect } from "vitest";
import { writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { createProject, makeClip } from "../src/core/project";
import { createAudioMixer } from "../src/media/audio-mixer";

it.skipIf(process.env.PITCH_BENCHMARK !== "1")(
  "processes the maximum 24 pitched stereo clips across a 180-second source",
  async () => {
    const channels = [440, 660].map((hz) =>
      Float32Array.from(
        { length: 180 * 48000 },
        (_, i) => 0.002 * Math.sin((2 * Math.PI * hz * i) / 48000),
      ),
    );
    const p = {
      ...createProject("audio"),
      clips: Array.from({ length: 24 }, (_, i) => ({
        ...makeClip("source", "audio", 180),
        pitchSemitones: i % 2 ? -24 + i : 24 - i,
        pitchCents: i % 2 ? -100 : 100,
      })),
    };
    const begin = performance.now();
    const mixer = await createAudioMixer(p, {
      source: { rate: 48000, channels },
    });
    const initialized = performance.now();
    const times: number[] = [];
    for (let at = 0; at < 1800; at++) {
      const start = performance.now();
      const result = mixer.mix(at / 10, 4800);
      times.push(performance.now() - start);
      expect(result).toHaveLength(9600);
      expect(Number.isFinite(result[1000])).toBe(true);
    }
    const sorted = times.slice().sort((a, b) => a - b);
    const report = {
      sourceSeconds: 180,
      clips: 24,
      channels: 2,
      initMs: initialized - begin,
      firstBlockMs: times[0],
      worstBlockMs: Math.max(...times),
      medianBlockMs: sorted[900],
      p99BlockMs: sorted[1782],
      totalMs: performance.now() - begin,
      maxRSSMiB: process.resourceUsage().maxRSS / 1024,
    };
    writeFileSync(
      "validation/pitch-resource.json",
      JSON.stringify(report, null, 2),
    );
    console.log(report);
  },
  300000,
);
