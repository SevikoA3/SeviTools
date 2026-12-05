import { ALL_FORMATS, Input, BlobSource, CanvasSink } from "mediabunny";
import { uid, type Asset, type Kind, type PCM } from "../core/project";
import { decodePCM } from "./decode";
import { LIMITS } from "./limits";
export { LIMITS } from "./limits";
export interface LoadedAsset {
  asset: Asset;
  input?: Input;
  image?: ImageBitmap;
  pcm?: PCM;
  preview?: CanvasSink;
  full?: CanvasSink;
}
export async function loadAsset(
  file: File,
  existingPCMBytes = 0,
  signal?: AbortSignal,
): Promise<LoadedAsset> {
  if (file.size > LIMITS.fileBytes)
    throw new Error(
      "The current local file limit is 256 MiB. Use a smaller source.",
    );
  const id = uid();
  if (file.type.startsWith("image/")) {
    const image = await createImageBitmap(file);
    if (image.width * image.height > LIMITS.imagePixels) {
      image.close();
      throw new Error("Image exceeds the 16-megapixel limit.");
    }
    return {
      asset: {
        id,
        name: file.name,
        file,
        kind: "image",
        width: image.width,
        height: image.height,
        duration: 1,
        hasAudio: false,
        sourceMime: file.type,
      },
      image,
    };
  }
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  try {
    const seconds = await input.computeDuration();
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > LIMITS.seconds)
      throw new Error("Source duration must be between 0 and 180 seconds.");
    const video = await input.getPrimaryVideoTrack(),
      audio = await input.getPrimaryAudioTrack();
    if (!video && !audio)
      throw new Error("The file has no readable video or audio track.");
    if (video && !(await video.canDecode()))
      throw new Error(
        "A video decoder for this file is unavailable in this browser.",
      );
    const width = video ? await video.getDisplayWidth() : 0,
      height = video ? await video.getDisplayHeight() : 0;
    if (width * height > 3840 * 2160)
      throw new Error(
        "Video sources are limited to 3840 × 2160. Physical-device support is not claimed.",
      );
    let pcm: PCM | undefined;
    if (audio) {
      const rate = await audio.getSampleRate(),
        channels = await audio.getNumberOfChannels(),
        frames = Math.ceil((seconds + 0.1) * rate);
      if (channels > 2)
        throw new Error(
          "Multichannel audio is not supported. Use mono or stereo.",
        );
      if (frames * channels * 4 + existingPCMBytes > LIMITS.pcmBytes)
        throw new Error(
          "Decoded audio exceeds the 96 MiB budget for the entire project.",
        );
      pcm = await decodePCM(file, LIMITS.pcmBytes - existingPCMBytes, signal);
    }
    const kind: Kind = video ? "video" : "audio";
    const sourceMime = (await input.getMimeType()).split(";")[0];
    const measuredBitrate = video
      ? (await video.computePacketStats(undefined, { metadataOnly: true }))
          .averageBitrate
      : undefined;
    return {
      asset: {
        id,
        name: file.name,
        file,
        kind,
        width,
        height,
        duration: seconds,
        hasAudio: !!audio,
        sourceMime,
        videoBitrate:
          measuredBitrate &&
          Number.isFinite(measuredBitrate) &&
          measuredBitrate > 0
            ? Math.round(measuredBitrate)
            : undefined,
      },
      input,
      pcm,
      preview: video
        ? new CanvasSink(video, { width: Math.min(960, width), poolSize: 2 })
        : undefined,
      full: video ? new CanvasSink(video, { poolSize: 1 }) : undefined,
    };
  } catch (e) {
    input.dispose();
    throw e;
  }
}
export const pcmBytes = (assets: Map<string, LoadedAsset>) =>
  [...assets.values()].reduce(
    (sum, a) =>
      sum + (a.pcm?.channels.reduce((n, c) => n + c.byteLength, 0) ?? 0),
    0,
  );
export const pcmMap = (assets: Map<string, LoadedAsset>) =>
  Object.fromEntries(
    [...assets].filter(([, a]) => a.pcm).map(([id, a]) => [id, a.pcm!]),
  );
export function disposeAssets(assets: Map<string, LoadedAsset>) {
  for (const a of assets.values()) {
    a.image?.close();
    a.input?.dispose();
  }
  assets.clear();
}
