import {
  startImageCompression,
  type CompressionSettings,
} from "../../media/image-compression";

export async function encodeImage(
  file: File,
  settings: CompressionSettings,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const job = startImageCompression(file, settings);
  signal.addEventListener("abort", job.cancel, { once: true });
  try {
    return (await job.promise).blob;
  } finally {
    signal.removeEventListener("abort", job.cancel);
  }
}
