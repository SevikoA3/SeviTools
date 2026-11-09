import { clipTrack, trackKind, type Asset, type Project } from "./project";

export function sourceFormat(asset: Asset) {
  const mime = (asset.sourceMime || asset.file.type)
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (asset.kind === "image") return mime;
  return (
    (
      {
        "video/mp4": "mp4",
        "video/webm": "webm",
        "audio/wav": "wav",
        "audio/x-wav": "wav",
        "audio/ogg": "ogg",
      } as Record<string, string>
    )[mime] ||
    mime ||
    "unknown"
  );
}

/** A byte-for-byte copy is safe only if every rendered track and export setting is unchanged. */
export function originalExport(
  project: Project,
  assets: Asset[],
  format: string,
  bitrate: number,
  quality: number,
): Asset | undefined {
  const visuals = project.clips.filter((c) => c.kind !== "audio");
  if (
    project.clips.some((c) =>
      project.tracks?.some(
        (t) =>
          t.kind === trackKind(c) &&
          t.number === clipTrack(c) &&
          (t.muted || (t.kind === "audio" && t.gain !== 1)),
      ),
    )
  )
    return;
  if (visuals.length !== 1 || project.background !== "transparent") return;
  const clip = visuals[0],
    asset = assets.find((a) => a.id === clip.assetId);
  if (
    !asset ||
    sourceFormat(asset) !== format ||
    project.width !== asset.width ||
    project.height !== asset.height
  )
    return;
  if (asset.kind === "image" && format !== "image/png" && quality !== 1) return;
  if (asset.kind === "video" && bitrate !== (asset.videoBitrate ?? 4000000))
    return;
  const t = clip.transform,
    crop = clip.crop;
  if (
    t.x !== 0 ||
    t.y !== 0 ||
    t.width !== asset.width ||
    t.height !== asset.height ||
    t.rotation !== 0 ||
    crop.x !== 0 ||
    crop.y !== 0 ||
    crop.width !== 1 ||
    crop.height !== 1
  )
    return;
  if (clip.flipX || clip.flipY || clip.adjustments) return;
  const audio = project.clips.filter((c) => c.kind === "audio");
  if (audio.length !== (asset.hasAudio ? 1 : 0)) return;
  if (
    project.clips.some(
      (c) =>
        c.assetId !== asset.id ||
        c.start !== 0 ||
        c.in !== 0 ||
        c.out !== asset.duration ||
        c.muted ||
        c.gain !== 1 ||
        c.fadeIn !== 0 ||
        c.fadeOut !== 0 ||
        (c.pitchSemitones ?? 0) !== 0 ||
        (c.pitchCents ?? 0) !== 0,
    )
  )
    return;
  return asset;
}
