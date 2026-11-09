/// <reference lib="webworker" />
import { Input, ALL_FORMATS, BlobSource, AudioSampleSink } from "mediabunny";
import type { PCM } from "../core/project";

self.onmessage = async (
  event: MessageEvent<{ file: File; maxBytes: number }>,
) => {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(event.data.file),
  });
  try {
    const seconds = await input.computeDuration(),
      audio = await input.getPrimaryAudioTrack();
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 180)
      throw new Error("Source duration must be between 0 and 180 seconds.");
    if (!audio || !(await audio.canDecode()))
      throw new Error(
        "An audio decoder is unavailable in the Worker. Audio was not silently discarded.",
      );
    const rate = await audio.getSampleRate(),
      count = await audio.getNumberOfChannels(),
      frames = Math.ceil((seconds + 0.1) * rate);
    if (count > 2)
      throw new Error(
        "Multichannel audio is not supported. Use mono or stereo.",
      );
    if (frames * count * 4 > event.data.maxBytes)
      throw new Error(
        "Decoded audio exceeds the 96 MiB budget for the entire project.",
      );
    const pcm: PCM = {
      rate,
      channels: Array.from({ length: count }, () => new Float32Array(frames)),
    };
    for await (const sample of new AudioSampleSink(audio).samples()) {
      try {
        if (sample.sampleRate !== rate || sample.numberOfChannels !== count)
          throw new Error(
            "Audio configuration changed partway through the source.",
          );
        const offset = Math.round(sample.timestamp * rate),
          skip = Math.max(0, -offset),
          start = Math.max(0, offset);
        const length = Math.min(sample.numberOfFrames - skip, frames - start);
        if (length > 0)
          for (let channel = 0; channel < count; channel++) {
            sample.copyTo(
              pcm.channels[channel].subarray(start, start + length),
              {
                planeIndex: channel,
                format: "f32-planar",
                frameOffset: skip,
                frameCount: length,
              },
            );
          }
      } finally {
        sample.close();
      }
    }
    self.postMessage(
      { pcm },
      pcm.channels.map((channel) => channel.buffer),
    );
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : "Audio decoding failed.",
    });
  } finally {
    input.dispose();
    self.close();
  }
};
