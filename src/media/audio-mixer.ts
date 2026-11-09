import {
  clamp,
  clipTrack,
  gainAt,
  mixBlock,
  type PCM,
  type Project,
} from "../core/project";
import initialize from "../vendor/signalsmith-stretch.mjs";
import { pitchOf } from "../core/audio-pitch";

const RATE = 48000;
const BLOCK = 4800;
type Engine = Awaited<ReturnType<typeof initialize>>;

class PitchStream {
  private next = NaN;
  private input = 0;
  private readonly length: number;
  private readonly pointer: number;
  private readonly latency: number;
  private readonly history: number;
  constructor(
    private engine: Engine,
    private pcm: PCM,
    semitones: number,
  ) {
    // Refined against independent tone spectra, including fractional semitones.
    engine._configure(pcm.channels.length, 8192, 1024, false);
    engine._setTransposeSemitones(semitones, 0);
    this.latency = engine._inputLatency() + engine._outputLatency();
    this.history = this.latency + engine._intervalSamples();
    this.length = BLOCK;
    this.pointer = engine._setBuffers(pcm.channels.length, this.length);
  }
  private process(frames: number) {
    for (let ch = 0; ch < this.pcm.channels.length; ch++) {
      const plane = new Float32Array(
        this.engine.HEAP8.buffer,
        this.pointer + ch * this.length * 4,
        frames,
      );
      const source = this.pcm.channels[ch];
      if (this.pcm.rate === RATE && Number.isInteger(this.input)) {
        plane.fill(0);
        const lo = Math.max(0, this.input),
          hi = Math.min(source.length, this.input + frames);
        if (hi > lo) plane.set(source.subarray(lo, hi), lo - this.input);
        continue;
      }
      for (let i = 0; i < frames; i++) {
        const at = ((this.input + i) * this.pcm.rate) / RATE;
        const ix = Math.floor(at),
          f = at - ix;
        plane[i] = (source[ix] ?? 0) * (1 - f) + (source[ix + 1] ?? 0) * f;
      }
    }
    this.engine._process(frames, frames);
    this.input += frames;
  }
  read(sourceFrame: number, frames: number) {
    if (
      Math.abs(sourceFrame - this.next) > 0.01 ||
      !Number.isFinite(this.next)
    ) {
      this.engine._reset();
      this.input = sourceFrame - this.history;
      let preroll = this.history + this.latency;
      while (preroll > 0) {
        const n = Math.min(BLOCK, preroll);
        this.process(n);
        preroll -= n;
      }
    }
    const output = this.pcm.channels.map(() => new Float32Array(frames));
    for (let at = 0; at < frames; at += BLOCK) {
      const n = Math.min(BLOCK, frames - at);
      this.process(n);
      output.forEach((plane, ch) =>
        plane.set(
          new Float32Array(
            this.engine.HEAP8.buffer,
            this.pointer + (ch + output.length) * this.length * 4,
            n,
          ),
          at,
        ),
      );
    }
    this.next = sourceFrame + frames;
    return output;
  }
}

/** Bounded streaming DSP; callers own source PCM and any prepared preview. */
export async function createAudioMixer(
  project: Project,
  pcm: Record<string, PCM>,
) {
  const streams = new Map<string, PitchStream>();
  for (const clip of project.clips) {
    if (
      clip.kind !== "audio" ||
      clip.muted ||
      !pcm[clip.assetId] ||
      !pitchOf(clip)
    )
      continue;
    const track = project.tracks?.find(
      (t) => t.kind === "audio" && t.number === clipTrack(clip),
    );
    if (!track?.muted)
      streams.set(
        clip.id,
        new PitchStream(await initialize(), pcm[clip.assetId], pitchOf(clip)),
      );
  }
  return {
    mix(start: number, frames: number) {
      const result = mixBlock(
        project.clips.filter((c) => !streams.has(c.id)),
        pcm,
        start,
        frames,
        RATE,
        2,
        project.tracks,
        false,
      );
      for (const clip of project.clips) {
        const stream = streams.get(clip.id);
        if (!stream) continue;
        const lo = Math.max(0, Math.ceil((clip.start - start) * RATE));
        const hi = Math.min(
          frames,
          Math.ceil((clip.start + clip.out - clip.in - start) * RATE),
        );
        if (hi <= lo) continue;
        const data = stream.read(
          (clip.in + start + lo / RATE - clip.start) * RATE,
          hi - lo,
        );
        const trackGain =
          project.tracks?.find(
            (t) => t.kind === "audio" && t.number === clipTrack(clip),
          )?.gain ?? 1;
        for (let i = lo; i < hi; i++) {
          const gain = gainAt(clip, start + i / RATE) * trackGain;
          for (let ch = 0; ch < 2; ch++)
            result[i * 2 + ch] +=
              data[Math.min(ch, data.length - 1)][i - lo] * gain;
        }
      }
      for (let i = 0; i < result.length; i++)
        result[i] = clamp(result[i], -1, 1);
      return result;
    },
  };
}
