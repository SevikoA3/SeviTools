/// <reference lib="webworker" />
import { CanvasSink } from "mediabunny";
import { LIMITS } from "./limits";
import { encodeGif, type GifFrame } from "./gif-encoder";
import { splitVideoRanges, type VideoRange } from "../core/video-tool-geometry";
import { openVideo, type OpenVideo } from "./video-tool-inspector";
import { renderVideoSegments } from "./video-tool-render";
import type {
  VideoToolMode,
  VideoToolOptions,
  VideoToolResult,
} from "./video-tools";

const maxOutputBytes = 48 * 1024 * 1024;

function safeBaseName(name: string) {
  return (
    name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9._-]+/g, "-") || "video"
  );
}

async function processGif(
  file: File,
  media: OpenVideo,
  options: VideoToolOptions,
) {
  const duration = Math.min(options.gifDuration ?? 3, media.duration, 5);
  if (!Number.isFinite(duration) || duration <= 0)
    throw new Error("GIF duration must be between 0 and 5 seconds.");
  const width = Math.min(media.width, 360);
  const height = Math.max(2, Math.round((width * media.height) / media.width));
  const frameCount = Math.max(1, Math.ceil(duration * 8));
  const sink = new CanvasSink(media.video, {
    width,
    height,
    fit: "contain",
    poolSize: 1,
  });
  const timestamps = Array.from(
    { length: frameCount },
    (_, index) => media.start + Math.min(index / 8, duration - 0.000001),
  );
  const frames: GifFrame[] = [];
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("The GIF frame canvas is unavailable.");
  for await (const frame of sink.canvasesAtTimestamps(timestamps)) {
    if (!frame) continue;
    context.drawImage(frame.canvas, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height).data;
    frames.push({ pixels, delayCentiseconds: 13 });
  }
  if (!frames.length)
    throw new Error("No video frames were found for this GIF.");
  const bytes = encodeGif(width, height, frames);
  if (bytes.byteLength > maxOutputBytes)
    throw new Error("The GIF exceeds the 48 MiB export limit.");
  return {
    outputs: [
      {
        name: safeBaseName(file.name) + ".gif",
        blob: new Blob([bytes.buffer as ArrayBuffer], { type: "image/gif" }),
      },
    ],
    sourceBytes: file.size,
  } satisfies VideoToolResult;
}

export async function processVideoTool(
  files: File[],
  mode: VideoToolMode,
  options: VideoToolOptions,
): Promise<VideoToolResult> {
  if (!files.length || files.length > LIMITS.assets)
    throw new Error("Choose between 1 and 12 video files.");
  if (files.reduce((total, file) => total + file.size, 0) > LIMITS.fileBytes)
    throw new Error("The selected videos must total 256 MiB or less.");
  if (mode === "merge" && files.length < 2)
    throw new Error("Choose at least two videos to merge.");
  if (mode !== "merge" && files.length > 1)
    throw new Error("Choose one video for this tool.");

  const sources: OpenVideo[] = [];
  try {
    for (const file of files) sources.push(await openVideo(file));
    const sourceBytes = files.reduce((total, file) => total + file.size, 0);
    if (mode === "gif") return await processGif(files[0], sources[0], options);

    let ranges: { media: OpenVideo; range: VideoRange; outputOffset: number }[];
    if (mode === "split") {
      const parts = splitVideoRanges(
        sources[0].duration,
        options.partDuration ?? 30,
      );
      ranges = parts.map((range) => ({
        media: sources[0],
        range,
        outputOffset: 0,
      }));
    } else if (mode === "merge") {
      let outputOffset = 0;
      ranges = sources.map((media) => {
        const segment = {
          media,
          range: { start: 0, end: media.duration },
          outputOffset,
        };
        outputOffset += media.duration;
        return segment;
      });
      if (outputOffset > LIMITS.seconds)
        throw new Error(
          "Merged video duration must be 180 seconds or shorter.",
        );
    } else {
      const media = sources[0];
      const speed = mode === "speed" ? (options.speed ?? 1) : 1;
      ranges = [
        { media, range: { start: 0, end: media.duration }, outputOffset: 0 },
      ];
      if (mode === "speed" && media.duration / speed > LIMITS.seconds)
        throw new Error("At this speed, output would exceed 180 seconds.");
    }

    const speed = mode === "speed" ? (options.speed ?? 1) : 1;
    const outputs: VideoToolResult["outputs"] = [];
    let totalOutputBytes = 0;
    if (mode === "split") {
      for (let index = 0; index < ranges.length; index++) {
        const segment = ranges[index];
        const duration = segment.range.end - segment.range.start;
        const encoded = await renderVideoSegments(
          [segment],
          mode,
          options,
          duration,
          maxOutputBytes - totalOutputBytes,
        );
        totalOutputBytes += encoded.blob.size;
        outputs.push({
          name:
            safeBaseName(files[0].name) +
            "-part-" +
            String(index + 1).padStart(2, "0") +
            "." +
            encoded.extension,
          blob: encoded.blob,
        });
      }
    } else {
      const duration =
        mode === "merge"
          ? ranges.reduce(
              (total, segment) =>
                total + segment.range.end - segment.range.start,
              0,
            )
          : sources[0].duration / speed;
      const encoded = await renderVideoSegments(
        ranges,
        mode,
        options,
        duration,
        maxOutputBytes,
      );
      outputs.push({
        name:
          safeBaseName(files[0].name) + "-" + mode + "." + encoded.extension,
        blob: encoded.blob,
      });
    }
    return { outputs, sourceBytes, targetMiB: options.targetMiB };
  } finally {
    for (const source of sources) source.input.dispose();
  }
}
