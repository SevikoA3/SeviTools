import { expect, it } from "vitest";
import {
  createProject,
  makeClip,
  mixBlock,
  type PCM,
} from "../src/core/project";
import * as audio from "../src/media/audio-mixer";
import { execFileSync } from "node:child_process";

const rate = 48000;
const tone: PCM = {
  rate,
  channels: [
    Float32Array.from(
      { length: rate * 3 },
      (_, i) => 0.1 * Math.sin((2 * Math.PI * 440 * i) / rate),
    ),
  ],
};
const project = (semitones = 0, cents = 0) => ({
  ...createProject("audio"),
  clips: [
    {
      ...makeClip("tone", "audio", 3),
      pitchSemitones: semitones,
      pitchCents: cents,
    },
  ],
});
function frequency(data: Float32Array) {
  return Number(
    execFileSync(
      "python3",
      [
        "-c",
        "import sys,numpy as np; x=np.frombuffer(sys.stdin.buffer.read(),dtype='<f4')[::2]; x=x[len(x)//4:]; y=np.abs(np.fft.rfft(x*np.hanning(len(x)))); k=np.argmax(y); a,b,c=np.log(y[k-1:k+2]); print((k+.5*(a-c)/(a-2*b+c))*48000/len(x))",
      ],
      {
        input: Buffer.from(data.buffer, data.byteOffset, data.byteLength),
        encoding: "utf8",
      },
    ),
  );
}

it("provides a tempo-preserving local mixer", () => {
  expect(audio.createAudioMixer).toBeTypeOf("function");
});
it.each([
  [12, 0, 880],
  [-12, 0, 220],
  [0, 50, 452.893],
  [0, -50, 427.474],
  [24, 100, 1864.655],
  [-24, -100, 103.826],
])(
  "shifts %s semitones/%s cents while retaining sample count",
  async (semitones, cents, expected) => {
    const mixer = await audio.createAudioMixer(project(semitones, cents), {
      tone,
    });
    const parts = Array.from({ length: 20 }, (_, i) =>
      mixer.mix(0.5 + i / 10, 4800),
    );
    const data = new Float32Array(rate * 4);
    parts.forEach((part, i) => {
      expect(part).toHaveLength(9600);
      data.set(part, i * 9600);
    });
    expect(frequency(data)).toBeCloseTo(expected, 0);
    expect(Math.max(...data.subarray(0, 9600))).toBeGreaterThan(0.04);
  },
);
it("bypasses zero pitch without changing samples and keeps independent clip settings", async () => {
  const p = project();
  const mixer = await audio.createAudioMixer(p, { tone });
  expect(mixer.mix(0.2, 4800)).toEqual(
    mixBlock(p.clips, { tone }, 0.2, 4800, rate),
  );
  const q = project(12);
  q.clips.push({
    ...makeClip("tone", "audio", 3),
    start: 3,
    pitchSemitones: -12,
    pitchCents: 0,
  });
  const shifted = await audio.createAudioMixer(q, { tone });
  expect(frequency(shifted.mix(1, rate))).toBeCloseTo(880, 0);
  expect(frequency(shifted.mix(4, rate))).toBeCloseTo(220, 0);
});
it("sums pitched and unpitched tracks before clipping the combined signal", async () => {
  const p = project(12);
  p.clips[0].assetId = "negative";
  p.clips.push({
    ...makeClip("positive", "audio", 3),
    pitchSemitones: 0,
    pitchCents: 0,
  });
  const pcm = {
    positive: { rate, channels: [new Float32Array(rate * 3).fill(1)] },
    negative: { rate, channels: [new Float32Array(rate * 3).fill(-0.75)] },
  };
  p.clips[1].gain = 1.5;
  const mixer = await audio.createAudioMixer(p, pcm);
  const pitched = await audio.createAudioMixer(
    { ...p, clips: [p.clips[0]] },
    pcm,
  );
  const raw = pitched.mix(1, 4800);
  const mixed = mixer.mix(1, 4800);
  const index = raw.findIndex((value) => value < -0.4);
  expect(index).toBeGreaterThanOrEqual(0);
  expect(mixed[index]).toBeCloseTo(Math.min(1, 1.5 + raw[index]), 3);
});
it("retains stereo channels, trimmed source time, envelope timing, and seek position", async () => {
  const rate = 44100;
  const pcm = {
    rate,
    channels: [440, 660].map((hz) =>
      Float32Array.from({ length: rate * 5 }, (_, i) => {
        const t = i / rate;
        return (
          0.1 *
          Math.sin(2 * Math.PI * hz * t) *
          Math.exp(-(((t - 2.5) / 0.2) ** 2))
        );
      }),
    ),
  };
  const p = project(12);
  Object.assign(p.clips[0], {
    start: 1,
    in: 1.5,
    out: 3.5,
    fadeIn: 0.2,
    fadeOut: 0.2,
  });
  const mixer = await audio.createAudioMixer(p, { tone: pcm });
  const full = mixer.mix(0, 4 * 48000);
  expect(full.subarray(0, 48000 * 2).every((x) => x === 0)).toBe(true);
  expect(full.subarray(3 * 48000 * 2).every((x) => x === 0)).toBe(true);
  const rms = Array.from({ length: 40 }, (_, block) =>
    Math.sqrt(
      full
        .subarray(block * 9600, (block + 1) * 9600)
        .reduce((n, x) => n + x * x, 0) / 9600,
    ),
  );
  const center = rms.indexOf(Math.max(...rms)) / 10 + 0.05;
  expect(center).toBeGreaterThan(1.85);
  expect(center).toBeLessThan(2.15);
  const stereo = mixer.mix(1.5, 48000);
  const right = new Float32Array(stereo.length);
  for (let i = 0; i < stereo.length; i += 2) right[i] = stereo[i + 1];
  expect(frequency(stereo)).toBeCloseTo(880, 0);
  expect(frequency(right)).toBeCloseTo(1320, 0);
});
it.each([
  [1, 440.254],
  [-1, 439.746],
])(
  "applies a one-cent adjustment of %s rather than rounding to zero",
  async (cents, expected) => {
    const mixer = await audio.createAudioMixer(project(0, cents), { tone });
    expect(
      Math.abs(frequency(mixer.mix(0.5, 2 * 48000)) - expected),
    ).toBeLessThan(0.15);
  },
);
