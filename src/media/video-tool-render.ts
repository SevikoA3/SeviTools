/// <reference lib="webworker" />
import {
  AudioSampleSink,
  AudioSampleSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
  type OutputFormat,
} from "mediabunny";
import { LIMITS } from "./limits";
import {
  clampVideoCrop,
  fitVideoDimensions,
  type VideoRange,
} from "../core/video-tool-geometry";
import { ensureAacEncoder } from "./aac-encoder";
import type { OpenVideo } from "./video-tool-inspector";
import type { VideoToolMode, VideoToolOptions } from "./video-tools";
import { addAudioSample } from "./video-tool-audio";

const maxOutputBytes = 48 * 1024 * 1024;
const frameRate = 30;
const audioSampleRate = 48_000;
const audioBitrate = 128_000;

type OutputConfig = {
  format: OutputFormat;
  videoCodec: "avc" | "vp9";
  audioCodec?: "aac" | "opus";
  extension: "mp4" | "webm";
  mime: "video/mp4" | "video/webm";
};

function boundedEvenSize(width: number, height: number) {
  const scale = Math.min(1, 1920 / width, 1080 / height);
  return {
    width: Math.max(2, Math.floor((width * scale) / 2) * 2),
    height: Math.max(2, Math.floor((height * scale) / 2) * 2),
  };
}

function bitrateFor(
  options: VideoToolOptions,
  duration: number,
  hasAudio: boolean,
) {
  if (!options.targetMiB) return 3_000_000;
  const bitsPerSecond = (options.targetMiB * 1024 * 1024 * 8) / duration;
  return Math.max(
    180_000,
    Math.min(
      12_000_000,
      Math.floor((bitsPerSecond - (hasAudio ? audioBitrate : 0)) * 0.82),
    ),
  );
}

async function selectOutput(
  width: number,
  height: number,
  bitrate: number,
  hasAudio: boolean,
) {
  const formats: OutputConfig[] = [
    {
      format: new Mp4OutputFormat({ fastStart: "fragmented" }),
      videoCodec: "avc",
      audioCodec: hasAudio ? "aac" : undefined,
      extension: "mp4",
      mime: "video/mp4",
    },
    {
      format: new WebMOutputFormat(),
      videoCodec: "vp9",
      audioCodec: hasAudio ? "opus" : undefined,
      extension: "webm",
      mime: "video/webm",
    },
  ];

  if (hasAudio) await ensureAacEncoder().catch(() => {});
  for (const candidate of formats) {
    if (!candidate.format.getSupportedCodecs().includes(candidate.videoCodec))
      continue;
    if (
      candidate.audioCodec &&
      !candidate.format.getSupportedCodecs().includes(candidate.audioCodec)
    )
      continue;
    if (
      !(await canEncodeVideo(candidate.videoCodec, {
        width,
        height,
        bitrate,
        frameRate,
      }))
    )
      continue;
    if (
      candidate.audioCodec &&
      !(await canEncodeAudio(candidate.audioCodec, {
        sampleRate: audioSampleRate,
        numberOfChannels: 2,
        bitrate: audioBitrate,
      }))
    )
      continue;
    return candidate;
  }
  throw new Error(
    "This browser has no supported local encoder for MP4/H.264 or WebM/VP9 at this size.",
  );
}

function outputSize(
  source: OpenVideo,
  mode: VideoToolMode,
  options: VideoToolOptions,
) {
  let crop = { x: 0, y: 0, width: source.width, height: source.height };
  if (mode === "crop" && options.crop)
    crop = clampVideoCrop(options.crop, source.width, source.height);
  const rotation = mode === "rotate" ? (options.rotation ?? 90) : 0;
  if (![0, 90, 180, 270].includes(rotation))
    throw new Error("Choose a rotation of 90°, 180°, or 270°.");
  if (
    mode === "resize" &&
    (!Number.isFinite(options.width) ||
      !Number.isFinite(options.height) ||
      options.width! < 2 ||
      options.width! > 1920 ||
      options.height! < 2 ||
      options.height! > 1080)
  )
    throw new Error("Resize dimensions must be between 2 × 2 and 1920 × 1080.");
  const rotatedWidth =
    rotation === 90 || rotation === 270 ? crop.height : crop.width;
  const rotatedHeight =
    rotation === 90 || rotation === 270 ? crop.width : crop.height;
  const size =
    mode === "resize"
      ? fitVideoDimensions(
          crop.width,
          crop.height,
          options.width!,
          options.height!,
        )
      : boundedEvenSize(rotatedWidth, rotatedHeight);
  return { crop, rotation, ...size };
}

function drawFrame(
  context: OffscreenCanvasRenderingContext2D,
  frame: HTMLCanvasElement | OffscreenCanvas,
  settings: ReturnType<typeof outputSize>,
  options: VideoToolOptions,
) {
  context.clearRect(0, 0, settings.width, settings.height);
  context.save();
  context.translate(settings.width / 2, settings.height / 2);
  context.rotate((settings.rotation * Math.PI) / 180);
  const flipHorizontal = options.flipHorizontal ? -1 : 1;
  const flipVertical = options.flipVertical ? -1 : 1;
  const scale = Math.min(
    settings.width /
      (settings.rotation % 180 ? settings.crop.height : settings.crop.width),
    settings.height /
      (settings.rotation % 180 ? settings.crop.width : settings.crop.height),
  );
  context.scale(scale * flipHorizontal, scale * flipVertical);
  context.drawImage(
    frame,
    settings.crop.x,
    settings.crop.y,
    settings.crop.width,
    settings.crop.height,
    -settings.crop.width / 2,
    -settings.crop.height / 2,
    settings.crop.width,
    settings.crop.height,
  );
  context.restore();
}

export async function renderVideoSegments(
  segments: { media: OpenVideo; range: VideoRange; outputOffset: number }[],
  mode: VideoToolMode,
  options: VideoToolOptions,
  outputDuration: number,
  remainingBytes: number,
) {
  const first = segments[0];
  if (!first) throw new Error("Choose a video to process.");
  const size = outputSize(first.media, mode, options);
  const speed = mode === "speed" ? (options.speed ?? 1) : 1;
  if (!Number.isFinite(speed) || speed < 0.5 || speed > 2)
    throw new Error("Video speed must be between 0.5× and 2×.");
  if (outputDuration > LIMITS.seconds)
    throw new Error("The processed video must be 180 seconds or shorter.");

  const hasAudio = segments.some(({ media }) => media.audio !== null);
  if (
    mode === "compress" &&
    (!Number.isFinite(options.targetMiB) ||
      options.targetMiB! < 0.5 ||
      options.targetMiB! > 48)
  )
    throw new Error("Choose a target size from 0.5 to 48 MiB.");
  const bitrate = bitrateFor(options, outputDuration, hasAudio);
  const config = await selectOutput(size.width, size.height, bitrate, hasAudio);
  const target = new BufferTarget();
  const byteLimit = Math.min(
    maxOutputBytes,
    remainingBytes,
    mode === "compress" && options.targetMiB
      ? options.targetMiB * 1024 * 1024
      : maxOutputBytes,
  );
  let outputExceededLimit = false;
  target.on("write", ({ end }) => {
    outputExceededLimit ||= end > byteLimit;
  });
  function ensureOutputWithinLimit() {
    if (outputExceededLimit)
      throw new Error(
        mode === "compress" && options.targetMiB
          ? "The output exceeded the selected target size. Choose a larger target or shorter video."
          : "The video output exceeds the 48 MiB export limit.",
      );
  }

  const output = new Output({ format: config.format, target });
  if (mode === "remove-metadata")
    output.setMetadataTags({ creationTime: null });
  const canvas = new OffscreenCanvas(size.width, size.height);
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("The video frame canvas is unavailable.");
  const videoSource = new CanvasSource(canvas, {
    codec: config.videoCodec,
    bitrate,
  });
  const audioSource = config.audioCodec
    ? new AudioSampleSource({
        codec: config.audioCodec,
        bitrate: audioBitrate,
        transform: { sampleRate: audioSampleRate, numberOfChannels: 2 },
      })
    : undefined;
  output.addVideoTrack(videoSource, { frameRate });
  if (audioSource) output.addAudioTrack(audioSource);

  try {
    await output.start();
    for (const item of segments) {
      const { media, range, outputOffset } = item;
      const duration = (range.end - range.start) / speed;
      const count = Math.max(1, Math.ceil(duration * frameRate));
      const videoTimes = Array.from(
        { length: count },
        (_, index) =>
          media.start +
          range.start +
          Math.min(
            (index / frameRate) * speed,
            range.end - range.start - 0.000001,
          ),
      );
      const frames = new CanvasSink(media.video, {
        poolSize: 1,
      }).canvasesAtTimestamps(videoTimes);
      const audioSamples =
        audioSource && media.audio
          ? new AudioSampleSink(media.audio).samples(
              media.start + range.start,
              media.start + range.end,
            )
          : undefined;
      let nextAudio = audioSamples?.next();

      for (let index = 0; index < count; index++) {
        const outputTime = outputOffset + index / frameRate;
        while (nextAudio) {
          const audio = await nextAudio;
          if (audio.done) {
            nextAudio = undefined;
            break;
          }
          const audioTime =
            outputOffset +
            (audio.value.timestamp - media.start - range.start) / speed;
          if (audioTime > outputTime) {
            nextAudio = Promise.resolve(audio);
            break;
          }
          await addAudioSample(
            audioSource!,
            audio.value,
            media,
            range,
            outputOffset,
            speed,
          );
          ensureOutputWithinLimit();
          nextAudio = audioSamples!.next();
        }

        const frame = await frames.next();
        if (!frame.value)
          throw new Error(
            "The video decoder did not return a frame at the requested time.",
          );
        const frameSize =
          mode === "merge"
            ? {
                ...size,
                crop: {
                  x: 0,
                  y: 0,
                  width: media.width,
                  height: media.height,
                },
                rotation: 0 as const,
              }
            : size;
        drawFrame(context, frame.value.canvas, frameSize, options);
        await videoSource.add(
          outputTime,
          Math.min(1 / frameRate, outputDuration - outputTime),
        );
        ensureOutputWithinLimit();
      }

      while (nextAudio) {
        const audio = await nextAudio;
        if (audio.done) break;
        await addAudioSample(
          audioSource!,
          audio.value,
          media,
          range,
          outputOffset,
          speed,
        );
        ensureOutputWithinLimit();
        nextAudio = audioSamples!.next();
      }
    }

    videoSource.close();
    audioSource?.close();
    await output.finalize();
    ensureOutputWithinLimit();
    if (!target.buffer) throw new Error("The video could not be encoded.");
    return {
      blob: new Blob([target.buffer], { type: config.mime }),
      extension: config.extension,
      mime: config.mime,
    };
  } finally {
    if (output.state !== "finalized") await output.cancel().catch(() => {});
  }
}
