/// <reference lib="webworker" />
import { ALL_FORMATS, BlobSource, Input } from "mediabunny";
import type { InputAudioTrack, InputVideoTrack } from "mediabunny";
import { LIMITS } from "./limits";
import type { VideoInfo } from "./video-tools";

export type OpenVideo = {
  input: Input;
  video: InputVideoTrack;
  audio: InputAudioTrack | null;
  start: number;
  duration: number;
  width: number;
  height: number;
};

function metadataTags(tags: Awaited<ReturnType<Input["getMetadataTags"]>>) {
  return Object.entries(tags)
    .filter(([name]) => name !== "raw" && name !== "images")
    .flatMap(([name, value]) => {
      if (value instanceof Date) return [{ name, value: value.toISOString() }];
      if (typeof value === "string" || typeof value === "number")
        return [{ name, value: String(value).slice(0, 2000) }];
      if (
        Array.isArray(value) &&
        value.every((entry) => typeof entry === "string")
      )
        return [{ name, value: value.join(", ").slice(0, 2000) }];
      return [];
    });
}

export async function openVideo(file: File): Promise<OpenVideo> {
  if (file.size > LIMITS.fileBytes)
    throw new Error("Choose a video smaller than 256 MiB.");

  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new Error("Choose a video with a readable video track.");
    const audio = await input.getPrimaryAudioTrack();
    const start = await video.getFirstTimestamp();
    const end = await video.computeDuration();
    const duration = end - start;
    const width = await video.getDisplayWidth();
    const height = await video.getDisplayHeight();

    if (
      !Number.isFinite(duration) ||
      duration <= 0 ||
      duration > LIMITS.seconds
    )
      throw new Error("Video tools support clips up to 180 seconds.");
    if (width < 2 || height < 2 || width * height > 3840 * 2160)
      throw new Error("Choose a video up to 4K resolution.");
    if (!(await video.canDecode()))
      throw new Error("This browser cannot decode the video track.");
    if (audio && !(await audio.canDecode()))
      throw new Error("This browser cannot decode the audio track.");

    return { input, video, audio, start, duration, width, height };
  } catch (error) {
    input.dispose();
    throw error;
  }
}

export async function inspectVideoFile(file: File): Promise<VideoInfo> {
  if (file.size > LIMITS.fileBytes)
    throw new Error("Choose a video smaller than 256 MiB.");
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new Error("Choose a video with a readable video track.");
    const audio = await input.getPrimaryAudioTrack();
    const start = await video.getFirstTimestamp();
    const duration = (await video.computeDuration()) - start;
    if (!Number.isFinite(duration) || duration <= 0)
      throw new Error("The video duration could not be read.");
    const tracks = await input.getTracks();
    return {
      name: file.name,
      type: await input.getMimeType(),
      duration,
      width: await video.getDisplayWidth(),
      height: await video.getDisplayHeight(),
      videoCodec: (await video.getCodec()) ?? "unknown",
      audioCodec: (await audio?.getCodec()) ?? "none",
      tracks: tracks.length,
      tags: metadataTags(await input.getMetadataTags()),
    };
  } finally {
    input.dispose();
  }
}
