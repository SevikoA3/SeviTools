import {
  createProject,
  makeClip,
  type Asset,
  type Clip,
  type PCM,
} from "../../core/project";
import { loadAsset } from "../../media/assets";
import { startExport } from "../../media/export";

export type AudioSource = { asset: Asset; pcm: PCM };
export type AudioOutput = { blob: Blob; name: string; label: string };
export type AudioFormat = "wav" | "ogg";

export async function readAudio(
  file: File,
  signal: AbortSignal,
  existingPCMBytes = 0,
): Promise<AudioSource> {
  const loaded = await loadAsset(file, existingPCMBytes, signal);
  try {
    signal.throwIfAborted();
    if (loaded.asset.kind !== "audio" || !loaded.pcm)
      throw new Error("Choose a supported mono or stereo audio file.");
    return { asset: loaded.asset, pcm: loaded.pcm };
  } finally {
    loaded.image?.close();
    loaded.input?.dispose();
  }
}

export function audioClip(source: AudioSource) {
  return makeClip(source.asset.id, "audio", source.asset.duration);
}

export async function renderAudio(
  sources: AudioSource[],
  clips: Clip[],
  format: AudioFormat,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const job = startExport(
    {
      project: { ...createProject("audio"), clips },
      assets: [],
      pcm: Object.fromEntries(sources.map(({ asset, pcm }) => [asset.id, pcm])),
      format,
      bitrate: 128_000,
    },
    () => {},
  );
  signal.addEventListener("abort", job.cancel, { once: true });
  try {
    const result = await job.promise;
    signal.throwIfAborted();
    if (!result.blob)
      throw new Error("The audio encoder did not return a downloadable file.");
    return result.blob;
  } finally {
    signal.removeEventListener("abort", job.cancel);
  }
}

export async function audioOutput(
  source: AudioSource,
  clips: Clip[],
  signal: AbortSignal,
  suffix: string,
  format: AudioFormat = "wav",
  label = `Download ${format.toUpperCase()}`,
): Promise<AudioOutput> {
  const blob = await renderAudio([source], clips, format, signal);
  return {
    blob,
    name: `${source.asset.name.replace(/\.[^.]+$/, "")}-${suffix}.${format}`,
    label,
  };
}
