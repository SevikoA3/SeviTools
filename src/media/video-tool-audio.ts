/// <reference lib="webworker" />
import { AudioSample, AudioSampleSource } from "mediabunny";
import type { OpenVideo } from "./video-tool-inspector";
import type { VideoRange } from "../core/video-tool-geometry";

export async function addAudioSample(
  source: AudioSampleSource,
  sample: AudioSample,
  media: OpenVideo,
  segment: VideoRange,
  outputOffset: number,
  speed: number,
) {
  const start = Math.max(sample.timestamp, media.start + segment.start);
  const end = Math.min(
    sample.timestamp + sample.duration,
    media.start + segment.end,
  );
  if (end <= start) {
    sample.close();
    return;
  }
  const startFrame = Math.max(
    0,
    Math.ceil((start - sample.timestamp) * sample.sampleRate),
  );
  const endFrame = Math.min(
    sample.numberOfFrames,
    Math.floor((end - sample.timestamp) * sample.sampleRate),
  );
  if (endFrame <= startFrame) {
    sample.close();
    return;
  }

  const clipped = sample.trim(startFrame, endFrame);
  sample.close();
  const timestamp =
    outputOffset + (clipped.timestamp - media.start - segment.start) / speed;
  if (speed === 1) {
    clipped.setTimestamp(Math.max(0, timestamp));
    try {
      await source.add(clipped);
    } finally {
      clipped.close();
    }
    return;
  }

  try {
    const channels = clipped.numberOfChannels;
    const data = new Float32Array(clipped.numberOfFrames * channels);
    clipped.copyTo(data, { planeIndex: 0, format: "f32" });
    const adjusted = new AudioSample({
      data,
      format: "f32",
      numberOfChannels: channels,
      sampleRate: Math.max(
        8000,
        Math.min(192000, Math.round(clipped.sampleRate * speed)),
      ),
      timestamp: Math.max(0, timestamp),
    });
    try {
      await source.add(adjusted);
    } finally {
      adjusted.close();
    }
  } finally {
    clipped.close();
  }
}
