import type { PCM } from "../core/project";

export function decodePCM(
  file: File,
  maxBytes: number,
  signal?: AbortSignal,
): Promise<PCM> {
  signal?.throwIfAborted();
  const worker = new Worker(new URL("./decode.worker.ts", import.meta.url), {
    type: "module",
  });
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      signal?.removeEventListener("abort", abort);
      worker.terminate();
    };
    const abort = () => {
      cleanup();
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", abort, { once: true });
    worker.onmessage = (event: MessageEvent<{ pcm?: PCM; error?: string }>) => {
      cleanup();
      if (event.data.pcm) resolve(event.data.pcm);
      else reject(new Error(event.data.error || "Audio decoding failed."));
    };
    worker.onerror = () => {
      cleanup();
      reject(
        new Error("Audio decode Worker failed. The source was not changed."),
      );
    };
    worker.postMessage({ file, maxBytes });
  });
}
