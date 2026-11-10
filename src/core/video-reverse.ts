import type { PCM, Project } from "./project";

export function applyReversedAsset(
  p: Project,
  id: string,
  assetId: string,
): Project {
  const clip = p.clips.find((c) => c.id === id);
  if (!clip || clip.kind !== "video")
    throw Error("Select a video clip to reverse.");
  const group = p.clips.filter(
    (c) => c.id === id || (clip.link && c.link === clip.link),
  );
  if (
    group.some(
      (c) =>
        c.assetId !== clip.assetId ||
        c.in !== clip.in ||
        c.out !== clip.out ||
        c.start !== clip.start,
    )
  )
    throw Error(
      "Linked clips have different timing or sources. Unlink them before reversing.",
    );
  return {
    ...p,
    clips: p.clips.map((c) =>
      group.includes(c) ? { ...c, assetId, in: 0, out: clip.out - clip.in } : c,
    ),
  };
}

export function* reverseFrameWindows(
  start: number,
  end: number,
  width: number,
  height: number,
) {
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end <= start ||
    end > 180
  )
    throw Error("Reverse source range must be within 0–180 seconds.");
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    width * height > 1920 * 1080
  )
    throw Error("Reverse video is limited to 1920 × 1080 pixels.");
  const length = end - start,
    frames = Math.ceil(length * 30);
  // Budget assumes RGBA, even when the decoder returns smaller YUV surfaces.
  const count = Math.max(
    1,
    Math.min(30, Math.floor((24 * 1024 * 1024) / (width * height * 4))),
  );
  for (let first = 0; first < frames; first += count) {
    yield Array.from(
      { length: Math.min(count, frames - first) },
      (_, offset) => {
        const index = first + offset,
          timestamp = index / 30,
          duration = Math.min(1 / 30, length - timestamp);
        return {
          index,
          timestamp,
          duration,
          source: end - timestamp - duration / 2,
        };
      },
    );
  }
}

export function reverseAudioBlock(
  pcm: PCM,
  start: number,
  end: number,
  offset: number,
  frames: number,
) {
  const channels = pcm.channels.length,
    total = Math.round((end - start) * pcm.rate),
    first = Math.round(start * pcm.rate);
  const data = new Float32Array(frames * channels);
  for (let i = 0; i < frames; i++)
    for (let c = 0; c < channels; c++)
      data[i * channels + c] =
        pcm.channels[c][first + total - 1 - offset - i] ?? 0;
  return data;
}
