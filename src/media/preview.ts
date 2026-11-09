import { clearComposition, drawClip, visualClips } from "../core/render";
import {
  duration,
  mixBlock,
  sourceTime,
  type Clip,
  type Project,
} from "../core/project";
import { pcmMap, type LoadedAsset } from "./assets";
import { SequentialCanvasCursor } from "./sequential-canvas";

const paints = new WeakMap<HTMLCanvasElement, number>();
type VideoFrameResolver = (
  clip: Clip,
  asset: LoadedAsset,
  time: number,
) => Promise<HTMLCanvasElement | OffscreenCanvas | ImageBitmap | undefined>;

export async function paint(
  canvas: HTMLCanvasElement,
  p: Project,
  assets: Map<string, LoadedAsset>,
  time: number,
  full = false,
  isCurrent = () => true,
  resolveVideoFrame?: VideoFrameResolver,
) {
  const version = (paints.get(canvas) ?? 0) + 1;
  paints.set(canvas, version);
  const scale = full ? 1 : Math.min(1, 960 / p.width, 640 / p.height);
  const w = Math.max(1, Math.round(p.width * scale)),
    h = Math.max(1, Math.round(p.height * scale));
  // Compose offscreen so asynchronous frame decode never leaves a half-drawn preview.
  const buffer = new OffscreenCanvas(w, h),
    ctx = buffer.getContext("2d")!;
  clearComposition(ctx, p);
  for (const c of visualClips(p, time)) {
    const asset = assets.get(c.assetId);
    if (!asset) continue;
    const frame =
      c.kind === "image"
        ? asset.image
        : resolveVideoFrame
          ? await resolveVideoFrame(c, asset, sourceTime(c, time)!)
          : (
              await (full ? asset.full : asset.preview)?.getCanvas(
                sourceTime(c, time)!,
              )
            )?.canvas;
    if (frame)
      drawClip(
        ctx,
        frame,
        "width" in frame ? frame.width : asset.asset.width,
        "height" in frame ? frame.height : asset.asset.height,
        c,
      );
  }
  if (!isCurrent() || paints.get(canvas) !== version) return;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const dest = canvas.getContext("2d")!;
  dest.clearRect(0, 0, w, h);
  dest.drawImage(buffer, 0, 0);
}

/** Sequentially decodes preview frames so playback does not seek the decoder every RAF. */
export class SequentialPreviewFrames {
  private cursors = new Map<
    string,
    {
      sink: NonNullable<LoadedAsset["preview"]>;
      cursor: SequentialCanvasCursor<
        HTMLCanvasElement | OffscreenCanvas | ImageBitmap
      >;
    }
  >();

  async get(
    clip: Clip,
    asset: LoadedAsset,
    time: number,
  ): Promise<HTMLCanvasElement | OffscreenCanvas | ImageBitmap | undefined> {
    const sink = asset.preview;
    if (!sink) return undefined;
    let entry = this.cursors.get(clip.id);
    if (!entry || entry.sink !== sink) {
      await entry?.cursor.reset();
      entry = {
        sink,
        cursor: new SequentialCanvasCursor((start) =>
          sink.canvases(start)[Symbol.asyncIterator](),
        ),
      };
      this.cursors.set(clip.id, entry);
    }
    return entry.cursor.get(time, 0.05);
  }

  reset() {
    for (const { cursor } of this.cursors.values()) void cursor.reset();
    this.cursors.clear();
  }
}
/** All audible playback comes from this clock. No HTML media element is ever played. */
export class PreviewClock {
  context?: AudioContext;
  private sources = new Set<AudioBufferSourceNode>();
  private timer?: ReturnType<typeof setInterval>;
  private base = 0;
  private origin = 0;
  private scheduled = 0;
  private end = 0;
  private running = false;
  get time() {
    return this.running && this.context
      ? Math.max(
          this.base,
          Math.min(
            this.end,
            this.base + this.context.currentTime - this.origin,
          ),
        )
      : this.base;
  }
  async play(
    p: Project,
    assets: Map<string, LoadedAsset>,
    from: number,
    onEnd: () => void,
  ) {
    this.pause();
    this.context ??= new AudioContext({ sampleRate: 48000 });
    await this.context.resume();
    const context = this.context,
      pcm = pcmMap(assets);
    this.base = from;
    this.end = duration(p);
    this.origin = context.currentTime + 0.08;
    this.scheduled = from;
    this.running = true;
    const schedule = () => {
      if (!this.running) return;
      while (this.scheduled < Math.min(this.end, this.time + 0.4)) {
        const frames = Math.min(
          4800,
          Math.round((this.end - this.scheduled) * 48000),
        );
        if (frames <= 0) break;
        const data = mixBlock(
          p.clips,
          pcm,
          this.scheduled,
          frames,
          48000,
          2,
          p.tracks,
        );
        const buffer = context.createBuffer(2, frames, 48000);
        for (let ch = 0; ch < 2; ch++) {
          const plane = buffer.getChannelData(ch);
          for (let i = 0; i < frames; i++) plane[i] = data[i * 2 + ch];
        }
        const node = context.createBufferSource();
        node.buffer = buffer;
        node.connect(context.destination);
        this.sources.add(node);
        node.onended = () => {
          node.disconnect();
          this.sources.delete(node);
        };
        node.start(
          Math.max(context.currentTime, this.origin + this.scheduled - from),
        );
        this.scheduled += frames / 48000;
      }
      if (this.time >= this.end) {
        this.pause();
        onEnd();
      }
    };
    schedule();
    this.timer = setInterval(schedule, 40);
  }
  pause() {
    this.base = this.time;
    this.running = false;
    clearInterval(this.timer);
    for (const source of this.sources) {
      source.stop();
      source.disconnect();
    }
    this.sources.clear();
    return this.base;
  }
  seek(t: number) {
    this.pause();
    this.base = Math.max(0, t);
  }
  async dispose() {
    this.pause();
    await this.context?.close();
  }
}
export function canvasBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality = 0.9,
): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) =>
        b && b.type === type
          ? resolve(b)
          : reject(new Error(`Encoder ${type} is unavailable.`)),
      type,
      quality,
    ),
  );
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
