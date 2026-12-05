import {
  ALL_FORMATS,
  AudioSample,
  AudioSampleSink,
  AudioSampleSource,
  BlobSource,
  BufferTarget,
  Input,
  Output,
  WavOutputFormat,
} from "mediabunny";
import { LIMITS } from "../../../media/limits";

export async function normalizeAudio(
  file: File,
  targetDb: number,
  signal: AbortSignal,
) {
  if (!Number.isFinite(targetDb) || targetDb > 0 || targetDb < -60)
    throw new Error("Choose a peak from −60 to 0 dBFS.");
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  const cancel = () => input.dispose();
  signal.addEventListener("abort", cancel, { once: true });
  let output: Output | undefined;
  try {
    const track = await input.getPrimaryAudioTrack();
    if (
      !track ||
      !(await track.canDecode()) ||
      (await input.getPrimaryVideoTrack())
    )
      throw new Error("Choose a supported audio file with no video track.");
    const numberOfChannels = await track.getNumberOfChannels();
    const sampleRate = await track.getSampleRate();
    const first = await track.getFirstTimestamp();
    const duration = (await track.computeDuration()) - first;
    if (
      !Number.isFinite(duration) ||
      duration <= 0 ||
      duration > LIMITS.seconds ||
      ![1, 2].includes(numberOfChannels)
    )
      throw new Error("Choose mono or stereo audio up to 180 seconds long.");
    const maxBytes = 48 * 1024 * 1024;
    if (duration * sampleRate * numberOfChannels * 2 > maxBytes - 4096)
      throw new Error("The estimated WAV size exceeds 48 MiB.");

    const sink = new AudioSampleSink(track);
    let peak = 0;
    function samples(sample: AudioSample) {
      if (
        sample.sampleRate !== sampleRate ||
        sample.numberOfChannels !== numberOfChannels
      )
        throw new Error(
          "The audio channel count or sample rate changes in this file.",
        );
      const data = new Float32Array(sample.numberOfFrames * numberOfChannels);
      sample.copyTo(data, { planeIndex: 0, format: "f32" });
      return data;
    }
    for await (const sample of sink.samples()) {
      try {
        signal.throwIfAborted();
        for (const value of samples(sample))
          peak = Math.max(peak, Math.abs(value));
      } finally {
        sample.close();
      }
    }
    const gain = peak > 0 ? 10 ** (targetDb / 20) / peak : 1;
    const target = new BufferTarget();
    target.on("write", ({ end }) => {
      if (end > maxBytes) throw new Error("The WAV exceeds 48 MiB.");
    });
    output = new Output({ format: new WavOutputFormat(), target });
    const source = new AudioSampleSource({ codec: "pcm-s16" });
    output.addAudioTrack(source);
    await output.start();
    for await (const sample of sink.samples()) {
      try {
        signal.throwIfAborted();
        const data = samples(sample);
        for (let index = 0; index < data.length; index++) data[index] *= gain;
        const normalized = new AudioSample({
          format: "f32",
          data,
          numberOfChannels,
          sampleRate,
          timestamp: Math.max(0, sample.timestamp - first),
        });
        try {
          await source.add(normalized);
        } finally {
          normalized.close();
        }
      } finally {
        sample.close();
      }
    }
    await output.finalize();
    if (!target.buffer) throw new Error("The audio encoder produced no WAV.");
    return new Blob([target.buffer], { type: "audio/wav" });
  } finally {
    signal.removeEventListener("abort", cancel);
    input.dispose();
    if (output && output.state !== "finalized") await output.cancel();
  }
}
