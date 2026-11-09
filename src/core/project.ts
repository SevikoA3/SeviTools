export type Kind = "image" | "video" | "audio";
export const MAX_CLIPS = 24;
export const MAX_TRACKS = 24;
export type TrackKind = "video" | "audio";
export interface Track {
  kind: TrackKind;
  number: number;
  gain: number;
  muted: boolean;
}
export interface Transform {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}
export interface Crop {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface ImageAdjustments {
  brightness: number;
  contrast: number;
  saturation: number;
  grayscale: number;
}
export interface Asset {
  id: string;
  name: string;
  kind: Kind;
  file: File;
  width: number;
  height: number;
  duration: number;
  hasAudio: boolean;
  sourceMime?: string;
  videoBitrate?: number;
}
export interface Clip {
  id: string;
  assetId: string;
  kind: Kind;
  start: number;
  in: number;
  out: number;
  transform: Transform;
  flipX?: boolean;
  flipY?: boolean;
  adjustments?: Partial<ImageAdjustments>;
  crop: Crop;
  gain: number;
  muted: boolean;
  fadeIn: number;
  fadeOut: number;
  pitchSemitones?: number;
  pitchCents?: number;
  link?: string;
  track?: number;
}
export interface Project {
  version: 1;
  id: string;
  kind: Kind;
  width: number;
  height: number;
  background: string;
  clips: Clip[];
  tracks?: Track[];
}
export interface History<T> {
  past: T[];
  present: T;
  future: T[];
}
export interface PCM {
  rate: number;
  channels: Float32Array[];
}
export const uid = () => crypto.randomUUID();
export const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
export function createProject(kind: Kind): Project {
  return {
    version: 1,
    id: uid(),
    kind,
    width: 1280,
    height: 720,
    background: "transparent",
    clips: [],
    tracks:
      kind === "image"
        ? []
        : [
            ...(kind === "video"
              ? [{ kind: "video" as const, number: 1, gain: 1, muted: false }]
              : []),
            { kind: "audio", number: 1, gain: 1, muted: false },
          ],
  };
}
export function makeClip(
  assetId: string,
  kind: Kind,
  seconds: number,
  width = 1280,
  height = 720,
): Clip {
  return {
    id: uid(),
    assetId,
    kind,
    start: 0,
    in: 0,
    out: seconds,
    transform: { x: 0, y: 0, width, height, rotation: 0 },
    crop: { x: 0, y: 0, width: 1, height: 1 },
    gain: 1,
    muted: false,
    fadeIn: 0,
    fadeOut: 0,
  };
}
export function sourceTime(c: Clip, t: number): number | null {
  return t >= c.start && t < c.start + c.out - c.in ? c.in + t - c.start : null;
}
export const duration = (p: Project) =>
  Math.max(0, ...p.clips.map((c) => c.start + c.out - c.in));
export const trackKind = (c: Clip): TrackKind =>
  c.kind === "audio" ? "audio" : "video";
export const clipTrack = (c: Clip) =>
  Number.isInteger(c.track) ? clamp(c.track!, 1, MAX_TRACKS) : 1;
/** Fills gaps without discarding empty tracks or mixer settings. Legacy rows migrate on restore. */
export function tracksFor(p: Project): Track[] {
  if (p.kind === "image") return [];
  return (
    p.kind === "audio" ? (["audio"] as const) : (["video", "audio"] as const)
  ).flatMap((kind) => {
    const count = Math.min(
      MAX_TRACKS,
      Math.max(
        1,
        ...(p.tracks ?? []).filter((t) => t.kind === kind).map((t) => t.number),
        ...p.clips.filter((c) => trackKind(c) === kind).map(clipTrack),
      ),
    );
    return Array.from(
      { length: count },
      (_, i) =>
        p.tracks?.find((t) => t.kind === kind && t.number === i + 1) ?? {
          kind,
          number: i + 1,
          gain: 1,
          muted: false,
        },
    );
  });
}
export function normalizeTracks(p: Project): Project {
  const counts = { video: 0, audio: 0 };
  const clips = p.clips.map((c) => {
    const kind = trackKind(c);
    const track = c.track === undefined ? ++counts[kind] : clipTrack(c);
    counts[kind] = Math.max(counts[kind], track);
    return { ...c, track };
  });
  const next = { ...p, clips };
  return { ...next, tracks: tracksFor(next) };
}
export function addTrack(p: Project, kind: TrackKind): Project {
  if (p.kind === "image" || (kind === "video" && p.kind === "audio")) return p;
  const tracks = tracksFor(p),
    number = tracks.filter((t) => t.kind === kind).length + 1;
  return number > MAX_TRACKS
    ? p
    : { ...p, tracks: [...tracks, { kind, number, gain: 1, muted: false }] };
}
export function editTrack(
  p: Project,
  kind: TrackKind,
  number: number,
  patch: Partial<Pick<Track, "gain" | "muted">>,
): Project {
  return {
    ...p,
    tracks: tracksFor(p).map((t) =>
      t.kind === kind && t.number === number
        ? {
            ...t,
            ...patch,
            gain:
              patch.gain === undefined
                ? t.gain
                : Number.isFinite(patch.gain)
                  ? clamp(patch.gain, 0, 2)
                  : t.gain,
          }
        : t,
    ),
  };
}
/** Place imports in the lowest non-overlapping track, rather than covering an existing clip. */
export function appendClips(p: Project, additions: Clip[]): Project {
  let clips = [...p.clips];
  for (const c of additions) {
    const track = Array.from({ length: MAX_TRACKS }, (_, i) => i + 1).find(
      (number) =>
        !clips.some(
          (x) =>
            trackKind(x) === trackKind(c) &&
            clipTrack(x) === number &&
            x.start < c.start + c.out - c.in &&
            c.start < x.start + x.out - x.in,
        ),
    );
    if (!track) return p;
    clips.push({ ...c, track });
  }
  const next = { ...p, clips };
  return { ...next, tracks: tracksFor(next) };
}
export function editClip(
  p: Project,
  id: string,
  patch: Partial<Clip>,
): Project {
  const selected = p.clips.find((c) => c.id === id);
  const timing = Object.fromEntries(
    Object.entries(patch).filter(([k]) => ["start", "in", "out"].includes(k)),
  );
  const group = p.clips.filter(
    (c) => c.id === id || (selected?.link && c.link === selected.link),
  );
  const shift =
    patch.track === undefined || !selected
      ? 0
      : clamp(
          Math.round(patch.track) - clipTrack(selected),
          1 - Math.min(...group.map(clipTrack)),
          MAX_TRACKS - Math.max(...group.map(clipTrack)),
        );
  const ownPatch = { ...patch };
  if (patch.track !== undefined && selected)
    ownPatch.track = clipTrack(selected) + shift;
  const next = {
    ...p,
    clips: p.clips.map((c) =>
      c.id === id
        ? { ...c, ...ownPatch }
        : selected?.link && c.link === selected.link
          ? {
              ...c,
              ...timing,
              ...(patch.track === undefined
                ? {}
                : { track: clipTrack(c) + shift }),
            }
          : c,
    ),
  };
  return patch.track === undefined
    ? next
    : { ...next, tracks: tracksFor(next) };
}
export function unlinkClip(p: Project, id: string): Project {
  const link = p.clips.find((c) => c.id === id)?.link;
  return {
    ...p,
    clips: p.clips.map((c) =>
      link && c.link === link ? { ...c, link: undefined } : c,
    ),
  };
}
export function removeClip(p: Project, id: string): Project {
  const link = p.clips.find((c) => c.id === id)?.link;
  return {
    ...p,
    clips: p.clips.filter((c) => c.id !== id && (!link || c.link !== link)),
  };
}
export function splitClip(p: Project, id: string, t: number): Project {
  const selected = p.clips.find((c) => c.id === id);
  if (!selected || t <= selected.start || sourceTime(selected, t) === null)
    return p;
  const additions = p.clips.filter(
    (c) => c.id === id || (selected.link && c.link === selected.link),
  ).length;
  if (p.clips.length + additions > MAX_CLIPS) return p;
  const rightLink = selected.link ? uid() : undefined;
  return {
    ...p,
    clips: p.clips.flatMap((c) => {
      if (c.id !== id && (!selected.link || c.link !== selected.link))
        return [c];
      const at = c.in + t - c.start;
      return [
        { ...c, out: at, fadeOut: 0 },
        { ...c, id: uid(), start: t, in: at, fadeIn: 0, link: rightLink },
      ];
    }),
  };
}
export function historyPush<T>(h: History<T>, next: T): History<T> {
  return { past: [...h.past.slice(-49), h.present], present: next, future: [] };
}
export function historyUndo<T>(h: History<T>): History<T> {
  if (!h.past.length) return h;
  return {
    past: h.past.slice(0, -1),
    present: h.past.at(-1)!,
    future: [h.present, ...h.future],
  };
}
export function historyRedo<T>(h: History<T>): History<T> {
  if (!h.future.length) return h;
  return {
    past: [...h.past, h.present],
    present: h.future[0],
    future: h.future.slice(1),
  };
}
export function transformPoint(t: Transform, x: number, y: number) {
  const a = (t.rotation * Math.PI) / 180,
    dx = x - t.width / 2,
    dy = y - t.height / 2;
  return {
    x: t.x + t.width / 2 + dx * Math.cos(a) - dy * Math.sin(a),
    y: t.y + t.height / 2 + dx * Math.sin(a) + dy * Math.cos(a),
  };
}
export function gainAt(c: Clip, t: number) {
  if (c.muted || sourceTime(c, t) === null) return 0;
  const elapsed = t - c.start,
    remaining = c.out - c.in - elapsed;
  return (
    c.gain *
    Math.min(
      1,
      c.fadeIn ? elapsed / c.fadeIn : 1,
      c.fadeOut ? remaining / c.fadeOut : 1,
    )
  );
}
/** Interleaved f32, bounded block, linear resampling; identical preview/export envelope. */
export function mixBlock(
  clips: Clip[],
  pcm: Record<string, PCM>,
  start: number,
  frames: number,
  rate: number,
  channels = 2,
  tracks: Track[] = [],
  limit = true,
) {
  const result = new Float32Array(frames * channels);
  for (const c of clips) {
    const track = tracks.find(
      (t) => t.kind === "audio" && t.number === clipTrack(c),
    );
    if (track?.muted) continue;
    if (c.kind !== "audio" || c.muted || !pcm[c.assetId]) continue;
    const data = pcm[c.assetId];
    const lo = Math.max(0, Math.ceil((c.start - start) * rate));
    const hi = Math.min(
      frames,
      Math.ceil((c.start + c.out - c.in - start) * rate),
    );
    for (let i = lo; i < hi; i++) {
      const time = start + i / rate,
        at = (c.in + time - c.start) * data.rate,
        ix = Math.floor(at),
        f = at - ix,
        gain = gainAt(c, time) * (track?.gain ?? 1);
      for (let ch = 0; ch < channels; ch++) {
        const source = data.channels[Math.min(ch, data.channels.length - 1)];
        result[i * channels + ch] +=
          ((source[ix] ?? 0) * (1 - f) +
            (source[ix + 1] ?? source[ix] ?? 0) * f) *
          gain;
      }
    }
  }
  if (limit)
    for (let i = 0; i < result.length; i++) result[i] = clamp(result[i], -1, 1);
  return result;
}
