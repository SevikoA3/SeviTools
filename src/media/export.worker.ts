/// <reference lib="webworker" />
import {
  Input,
  ALL_FORMATS,
  BlobSource,
  VideoSampleSink,
  type VideoSample,
  Output,
  CanvasSource,
  AudioSample,
  AudioSampleSource,
  BufferTarget,
  StreamTarget,
  WebMOutputFormat,
  Mp4OutputFormat,
  WavOutputFormat,
  OggOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
} from "mediabunny";
import { clearComposition, drawClip, visualClips } from "../core/render";
import { duration, sourceTime } from "../core/project";
import { createAudioMixer } from "./audio-mixer";
import type { ExportRequest } from "./export";
import { lockTemporaryJob } from "../core/temporary-jobs";
import { SequentialSampleCursor } from "./sequential-sample";
import { ensureAacEncoder } from "./aac-encoder";

let cancelled = false,
  busy = false;
self.onmessage = async (
  e: MessageEvent<
    ExportRequest & { cancel?: boolean; streamDownload?: boolean }
  >,
) => {
  if (e.data.cancel) {
    cancelled = true;
    return;
  }
  if (busy) return;
  busy = true;
  cancelled = false;
  const inputs: Input[] = [],
    images: ImageBitmap[] = [];
  const sequential = new Map<string, SequentialSampleCursor<VideoSample>>();
  let output: Output | undefined,
    root: FileSystemDirectoryHandle | undefined,
    temp: string | undefined,
    releaseJob: (() => void) | undefined;
  let response: {
    result?: { blob?: Blob; temp?: string; size: number };
    error?: string;
  } = {};
  try {
    const { project: p, assets, pcm, format, bitrate } = e.data;
    const seconds = duration(p),
      rate = 48000,
      channels = 2,
      isVideo = p.kind === "video";
    const hasAudio = p.clips.some((c) => c.kind === "audio" && !c.muted);
    if (!seconds || seconds > 180)
      throw new Error("Export timeline duration must be 0–180 seconds.");
    if (p.width * p.height > 1920 * 1080 && isVideo)
      throw new Error("Video export is limited to 1920 × 1080.");
    const vCodec = format === "mp4" ? "avc" : "vp9";
    const aCodec =
      format === "wav" ? "pcm-s16" : format === "mp4" ? "aac" : "opus";
    if (hasAudio && format === "mp4") await ensureAacEncoder();
    if (
      isVideo &&
      !(await canEncodeVideo(vCodec, {
        width: p.width,
        height: p.height,
        bitrate,
        frameRate: 30,
      }))
    )
      throw new Error(
        "A video encoder for this resolution/quality is unavailable in the Worker.",
      );
    if (
      hasAudio &&
      !(await canEncodeAudio(aCodec, {
        sampleRate: rate,
        numberOfChannels: channels,
        bitrate: format === "wav" ? undefined : 128000,
      }))
    )
      throw new Error("An audio encoder is unavailable in the Worker.");
    const estimate =
      seconds *
      (isVideo ? bitrate / 8 + 24000 : format === "wav" ? 192000 : 24000) *
      1.3;
    let target: BufferTarget | StreamTarget;
    try {
      root = await navigator.storage.getDirectory();
      temp = `sevitools-job-${crypto.randomUUID()}`;
      releaseJob = await lockTemporaryJob(temp);
      const handle = await root.getFileHandle(temp, { create: true });
      const writable = await handle.createWritable();
      target = new StreamTarget(writable, {
        chunked: true,
        chunkSize: 1024 * 1024,
      });
    } catch {
      if (temp && root) await root.removeEntry(temp).catch(() => {});
      temp = undefined;
      releaseJob?.();
      releaseJob = undefined;
      if (estimate > 48 * 1024 * 1024)
        throw new Error(
          "OPFS is unavailable. The estimated output exceeds the 48 MiB memory fallback.",
        );
      target = new BufferTarget();
      target.on("write", ({ end }) => {
        if (end > 48 * 1024 * 1024)
          throw new Error("Output exceeds the 48 MiB memory limit.");
      });
    }
    const outputFormat =
      format === "mp4"
        ? new Mp4OutputFormat({ fastStart: "fragmented" })
        : format === "wav"
          ? new WavOutputFormat()
          : format === "ogg"
            ? new OggOutputFormat()
            : new WebMOutputFormat();
    output = new Output({ format: outputFormat, target });
    const canvas = new OffscreenCanvas(p.width, p.height),
      // Video output already flattens transparent composition onto black.
      ctx = canvas.getContext("2d", { alpha: false })!;
    const videoSource = isVideo
      ? new CanvasSource(canvas, { codec: vCodec, bitrate })
      : undefined;
    const audioSource =
      hasAudio || !isVideo
        ? new AudioSampleSource({
            codec: aCodec,
            bitrate: format === "wav" ? undefined : 128000,
          })
        : undefined;
    if (videoSource) output.addVideoTrack(videoSource, { frameRate: 30 });
    if (audioSource) output.addAudioTrack(audioSource);
    const visuals = new Map<
      string,
      {
        image?: ImageBitmap;
        sink?: VideoSampleSink;
        width: number;
        height: number;
      }
    >();
    for (const a of assets) {
      if (a.kind === "image") {
        const image = await createImageBitmap(a.file);
        images.push(image);
        visuals.set(a.id, { image, width: a.width, height: a.height });
      }
      if (a.kind === "video") {
        const input = new Input({
          formats: ALL_FORMATS,
          source: new BlobSource(a.file),
        });
        inputs.push(input);
        const track = await input.getPrimaryVideoTrack();
        if (!track || !(await track.canDecode()))
          throw new Error("An input decoder is unavailable in the Worker.");
        visuals.set(a.id, {
          sink: new VideoSampleSink(track),
          width: a.width,
          height: a.height,
        });
      }
    }
    await output.start();
    const mixer = await createAudioMixer(p, pcm);
    // At most one frame and one 100ms audio block are pending. Mux tracks in timeline order.
    const videoFrames = Math.ceil(seconds * 30);
    let vf = 0,
      af = 0;
    while (
      (videoSource && vf < videoFrames) ||
      (audioSource && af < Math.round(seconds * rate))
    ) {
      if (cancelled) throw new DOMException("Export cancelled", "AbortError");
      const vt = vf / 30,
        at = af / rate;
      if (
        videoSource &&
        vf < videoFrames &&
        (!audioSource || at >= seconds || vt <= at)
      ) {
        clearComposition(ctx, {
          ...p,
          background: p.background === "transparent" ? "#000000" : p.background,
        });
        for (const c of visualClips(p, vt)) {
          const a = visuals.get(c.assetId);
          if (!a) continue;
          const frame =
            a.image ??
            (a.sink
              ? await (
                  sequential.get(c.id) ??
                  (() => {
                    const cursor = new SequentialSampleCursor((start) =>
                      a.sink!.samples(start)[Symbol.asyncIterator](),
                    );
                    sequential.set(c.id, cursor);
                    return cursor;
                  })()
                ).get(sourceTime(c, vt)!)
              : undefined);
          if (frame) drawClip(ctx, frame, a.width, a.height, c);
        }
        await videoSource.add(vt, Math.min(1 / 30, seconds - vt));
        vf++;
      } else if (audioSource) {
        const frames = Math.min(4800, Math.round(seconds * rate) - af);
        const data = mixer.mix(at, frames);
        const sample = new AudioSample({
          data,
          format: "f32",
          numberOfChannels: channels,
          sampleRate: rate,
          timestamp: at,
        });
        try {
          await audioSource.add(sample);
        } finally {
          sample.close();
        }
        af += frames;
      }
      self.postMessage({
        progress: Math.min(1, (isVideo ? vf / 30 : af / rate) / seconds),
      });
    }
    videoSource?.close();
    audioSource?.close();
    await output.finalize();
    if (cancelled) throw new DOMException("Export cancelled", "AbortError");
    const blob =
      temp && root
        ? await (await root.getFileHandle(temp)).getFile()
        : new Blob([(target as BufferTarget).buffer!], {
            type: outputFormat.mimeType,
          });
    if (blob.size <= 48 * 1024 * 1024) {
      // Bounded detached snapshot permits immediate OPFS cleanup before reporting success.
      response = {
        result: {
          blob: temp
            ? new Blob([await blob.arrayBuffer()], {
                type: outputFormat.mimeType,
              })
            : blob,
          size: blob.size,
        },
      };
    } else if (temp && e.data.streamDownload) {
      // Service worker streams the OPFS file and removes it on stream completion/cancel.
      response = { result: { temp, size: blob.size } };
      temp = undefined;
    } else
      throw new Error(
        "Output >48 MiB requires the offline app shell for streamed downloads. Reload the production build or reduce the output size.",
      );
  } catch (error) {
    await output?.cancel().catch(() => {});
    response = {
      error: error instanceof Error ? error.message : "Export failed.",
    };
  } finally {
    for (const cursor of sequential.values())
      await cursor.reset().catch(() => {});
    for (const input of inputs) input.dispose();
    for (const image of images) image.close();
    if (temp && root) await root.removeEntry(temp).catch(() => {});
    releaseJob?.();
    self.postMessage(response);
    self.close();
  }
};
