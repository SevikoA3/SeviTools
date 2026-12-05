import {
  ALL_FORMATS,
  BlobSource,
  Input,
  type InputVideoTrack,
} from "mediabunny";
import { LIMITS } from "./limits";

export async function withLocalVideo<T>(
  file: File,
  signal: AbortSignal,
  operation: (
    video: InputVideoTrack,
    range: { first: number; duration: number },
  ) => Promise<T>,
) {
  signal.throwIfAborted();
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  const cancel = () => input.dispose();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new Error("This file has no video track.");
    if (!(await video.canDecode()))
      throw new Error("This video cannot be decoded locally.");
    const first = await video.getFirstTimestamp();
    const duration = (await video.computeDuration()) - first;
    const width = await video.getDisplayWidth();
    const height = await video.getDisplayHeight();
    if (
      !Number.isFinite(duration) ||
      duration <= 0 ||
      duration > LIMITS.seconds
    )
      throw new Error("Choose a video up to 180 seconds long.");
    if (width * height > 3840 * 2160)
      throw new Error("Choose a video within the 4K pixel limit.");
    return await operation(video, { first, duration });
  } finally {
    signal.removeEventListener("abort", cancel);
    input.dispose();
  }
}
