/// <reference lib="webworker" />
import {
  ALL_FORMATS,
  Input,
  BlobSource,
  VideoSampleSink,
  type VideoSample,
} from "mediabunny";
import {
  Output,
  BufferTarget,
  WebMOutputFormat,
  CanvasSource,
  AudioSampleSource,
  AudioSample,
  canEncodeVideo,
  canEncodeAudio,
} from "mediabunny";
import { reverseFrameWindows, reverseAudioBlock } from "../core/video-reverse";
import type { ReverseRequest } from "./video-reverse";

self.onmessage = async (event: MessageEvent<ReverseRequest>) => {
  const { file, start, end, pcm } = event.data;
  let input: Input | undefined, output: Output | undefined;
  const held: (VideoSample | null)[] = [];
  try {
    if (file.size > 256 * 1024 * 1024)
      throw Error("Reverse source exceeds the 256 MiB file limit.");
    input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode()))
      throw Error("A video decoder is unavailable in the Worker.");
    const width = await track.getDisplayWidth(),
      height = await track.getDisplayHeight();
    const windows = reverseFrameWindows(start, end, width, height);
    // Validate even before encoder creation or reading frames.
    const first = windows.next();
    if (end > (await input.computeDuration()) + 0.000001)
      throw Error("Reverse range exceeds the source duration.");
    if (
      !(await canEncodeVideo("vp9", {
        width,
        height,
        bitrate: 8000000,
        frameRate: 30,
      }))
    )
      throw Error("Reverse requires a local VP9 encoder for this resolution.");
    if (
      pcm &&
      !(await canEncodeAudio("opus", {
        sampleRate: pcm.rate,
        numberOfChannels: pcm.channels.length,
        bitrate: 128000,
      }))
    )
      throw Error(
        "Reverse requires a local Opus encoder to preserve linked audio.",
      );
    const target = new BufferTarget();
    target.on("write", ({ end }) => {
      if (end > 48 * 1024 * 1024)
        throw Error(
          "Reversed output exceeds the 48 MiB limit. Trim a shorter range.",
        );
    });
    output = new Output({ format: new WebMOutputFormat(), target });
    const canvas = new OffscreenCanvas(width, height),
      ctx = canvas.getContext("2d")!;
    const video = new CanvasSource(canvas, { codec: "vp9", bitrate: 8000000 });
    const audio = pcm
      ? new AudioSampleSource({ codec: "opus", bitrate: 128000 })
      : undefined;
    output.addVideoTrack(video, { frameRate: 30 });
    if (audio) output.addAudioTrack(audio);
    await output.start();
    const sink = new VideoSampleSink(track),
      firstTimestamp = await track.getFirstTimestamp(),
      seconds = end - start;
    const totalAudio = pcm ? Math.round(seconds * pcm.rate) : 0;
    let af = 0,
      window = first;
    while (!window.done) {
      const ordered = [...window.value].reverse();
      let sampleIndex = 0;
      for await (const sample of sink.samplesAtTimestamps(
        ordered.map((f) => f.source),
      )) {
        if (!sample && ordered[sampleIndex].source >= firstTimestamp)
          throw Error(
            "No decoded frame in the selected reverse range. The clips are unchanged.",
          );
        held.push(sample);
        sampleIndex++;
      }
      for (const frame of window.value) {
        const sample = held.pop()!;
        try {
          ctx.clearRect(0, 0, width, height);
          // A delayed video track has an initial empty interval. Reverse that
          // interval too, rather than extending its first picture backwards.
          sample?.draw(ctx, 0, 0, width, height);
          await video.add(frame.timestamp, frame.duration);
        } finally {
          sample?.close();
        }
        const until = Math.min(
          totalAudio,
          Math.round((frame.timestamp + frame.duration) * (pcm?.rate ?? 0)),
        );
        while (audio && pcm && af < until) {
          const frames = Math.min(4800, until - af);
          const sample = new AudioSample({
            data: reverseAudioBlock(pcm, start, end, af, frames),
            format: "f32",
            numberOfChannels: pcm.channels.length,
            sampleRate: pcm.rate,
            timestamp: af / pcm.rate,
          });
          try {
            await audio.add(sample);
          } finally {
            sample.close();
          }
          af += frames;
        }
        self.postMessage({
          progress: (frame.timestamp + frame.duration) / seconds,
        });
      }
      window = windows.next();
    }
    video.close();
    audio?.close();
    await output.finalize();
    self.postMessage({
      blob: new Blob([target.buffer!], { type: "video/webm" }),
    });
  } catch (error) {
    await output?.cancel().catch(() => {});
    self.postMessage({
      error:
        error instanceof Error
          ? error.message
          : "Reverse failed. The clips are unchanged.",
    });
  } finally {
    for (const sample of held) sample?.close();
    input?.dispose();
    self.close();
  }
};
