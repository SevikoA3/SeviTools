import type { PCM } from "../core/project";

export function decodePCM(file: File, maxBytes: number): Promise<PCM> {
  const worker = new Worker(new URL("./decode.worker.ts", import.meta.url), {
    type: "module",
  });
  return new Promise((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<{ pcm?: PCM; error?: string }>) => {
      worker.terminate();
      if (event.data.pcm) resolve(event.data.pcm);
      else reject(new Error(event.data.error || "Audio decoding failed."));
    };
    worker.onerror = () => {
      worker.terminate();
      reject(
        new Error("Audio decode Worker failed. The source was not changed."),
      );
    };
    worker.postMessage({ file, maxBytes });
  });
}
