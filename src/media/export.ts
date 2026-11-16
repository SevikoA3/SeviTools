import { canEncodeAudio, canEncodeVideo } from "mediabunny";
import type { Project, PCM, Asset } from "../core/project";
import { ensureAacEncoder } from "./aac-encoder";
export type ExportFormat = "webm" | "mp4" | "wav" | "ogg";
export interface ExportRequest {
  project: Project;
  assets: Asset[];
  pcm: Record<string, PCM>;
  format: ExportFormat;
  bitrate: number;
}
export interface ExportResult {
  blob?: Blob;
  temp?: string;
  size: number;
}
export async function availableFormats(p: Project, bitrate: number) {
  const audio = p.clips.some((c) => c.kind === "audio" && !c.muted);
  const options = { width: p.width, height: p.height, bitrate, frameRate: 30 };
  const audioOptions = {
    sampleRate: 48000,
    numberOfChannels: 2,
    bitrate: 128000,
  };
  if (p.kind === "audio")
    return [
      { value: "wav", label: "WAV · PCM 16-bit" },
      ...((await canEncodeAudio("opus", audioOptions))
        ? [{ value: "ogg", label: "Ogg · Opus" }]
        : []),
    ];
  const results = [];
  if (
    (await canEncodeVideo("vp9", options)) &&
    (!audio || (await canEncodeAudio("opus", audioOptions)))
  )
    results.push({ value: "webm", label: "WebM · VP9 / Opus" });
  if (await canEncodeVideo("avc", options)) {
    if (audio) await ensureAacEncoder();
    if (!audio || (await canEncodeAudio("aac", audioOptions)))
      results.push({ value: "mp4", label: "MP4 · H.264 / AAC" });
  }
  return results;
}
export function startExport(
  request: ExportRequest,
  onProgress: (p: number) => void,
) {
  const worker = new Worker(new URL("./export.worker.ts", import.meta.url), {
    type: "module",
  });
  let settled = false,
    cancelling = false,
    cancelTimer: ReturnType<typeof setTimeout> | undefined;
  let abort = () => {};
  const stop = () => {
    settled = true;
    clearTimeout(cancelTimer);
    worker.terminate();
  };
  const promise = new Promise<ExportResult>((resolve, reject) => {
    abort = () => {
      stop();
      reject(new DOMException("Export cancelled", "AbortError"));
    };
    worker.onmessage = (e) => {
      if (settled) return;
      const m = e.data;
      if (cancelling) {
        if (m.result || m.error) abort();
        return;
      }
      if (m.progress !== undefined) onProgress(m.progress);
      if (m.result) {
        stop();
        resolve(m.result);
      } else if (m.error) {
        stop();
        reject(new Error(m.error));
      }
    };
    worker.onerror = () => {
      if (settled) return;
      if (cancelling) return abort();
      stop();
      reject(
        new Error(
          "Media Worker failed. Try a lower resolution or shorter duration.",
        ),
      );
    };
    worker.postMessage({
      ...request,
      streamDownload: !!navigator.serviceWorker?.controller,
    });
  });
  return {
    promise,
    cancel: () => {
      if (settled || cancelling) return;
      cancelling = true;
      // Allow OPFS cleanup first, but don't wait forever on a stalled codec.
      cancelTimer = setTimeout(abort, 2000);
      worker.postMessage({ cancel: true });
    },
  };
}
