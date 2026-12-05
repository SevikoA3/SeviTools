import type { PixelCrop } from "../core/image-crop";

export type ImageFormat = "image/png" | "image/jpeg" | "image/webp";
export interface CompressionSettings {
  width?: number;
  height?: number;
  format: ImageFormat;
  quality: number;
  background?: string;
  crop?: PixelCrop;
  rotation?: number;
  fit?: "contain";
  targetBytes?: number;
}
export interface CompressionResult {
  blob: Blob;
  quality: number;
  targetMet?: boolean;
}
export function startImageCompression(
  file: File,
  settings: CompressionSettings,
) {
  const worker = new Worker(
    new URL("./image-compression.worker.ts", import.meta.url),
    { type: "module" },
  );
  let rejectJob: (reason: Error) => void;
  const promise = new Promise<CompressionResult>((resolve, reject) => {
    rejectJob = reject;
    worker.onmessage = (
      event: MessageEvent<{ result?: CompressionResult; error?: string }>,
    ) => {
      worker.terminate();
      if (event.data.result) resolve(event.data.result);
      else reject(new Error(event.data.error || "Image encoding failed."));
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new Error("Image encoding failed. Try a smaller image."));
    };
    worker.postMessage({ file, settings });
  });
  return {
    promise,
    cancel() {
      worker.terminate();
      rejectJob(new DOMException("Compression cancelled.", "AbortError"));
    },
  };
}
