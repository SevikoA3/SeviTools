import { useEffect, useRef, useState, type RefObject } from "react";
import {
  clamp,
  clipTrack,
  trackKind,
  MAX_TRACKS,
  type Clip,
  type Project,
  type TrackKind,
} from "../../core/project";
import { snapTime, timelineTargets } from "../../core/snapping";
import type { LoadedAsset } from "../../media/assets";

export function useClipDrag({
  project,
  assets,
  viewport,
  zoom,
  time,
  disabled,
  toolMode,
  magnet,
  onSelect,
  onMove,
  onTrim,
}: {
  project: Project;
  assets: Map<string, LoadedAsset>;
  viewport: RefObject<HTMLDivElement | null>;
  zoom: number;
  time: number;
  disabled: boolean;
  toolMode: "select" | "razor";
  magnet: boolean;
  onSelect: (id: string) => void;
  onMove: (id: string, start: number, track?: number) => void;
  onTrim: (id: string, patch: Partial<Clip>) => void;
}) {
  const drag = useRef<{
    x: number;
    y: number;
    scrollTop: number;
    rows: { kind: TrackKind; number: number; top: number; height: number }[];
    clip: Clip;
    mode: "move" | "in" | "out";
    patch: Partial<Clip>;
  } | null>(null);
  const [live, setLive] = useState<{ id: string; patch: Partial<Clip> }>(),
    [snap, setSnap] = useState<number>();
  const begin = (
    e: React.PointerEvent<HTMLButtonElement>,
    clip: Clip,
    mode: "move" | "in" | "out",
  ) => {
    e.stopPropagation();
    if (disabled || toolMode === "razor" || e.button !== 0) return;
    onSelect(clip.id);
    if (e.nativeEvent.isTrusted) e.currentTarget.setPointerCapture(e.pointerId);
    const rows = [
      ...(viewport.current?.querySelectorAll<HTMLElement>(".timeline-row") ??
        []),
    ].map((el) => ({
      kind: el.dataset.trackKind as TrackKind,
      number: Number(el.dataset.trackNumber),
      top: el.getBoundingClientRect().top,
      height: el.getBoundingClientRect().height,
    }));
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      scrollTop: viewport.current?.scrollTop ?? 0,
      rows,
      clip,
      mode,
      patch: {},
    };
  };
  const move = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || toolMode !== "select") return;
    const c = d.clip,
      delta = (e.clientX - d.x) / zoom,
      targets = timelineTargets(project.clips, c, time);
    let patch: Partial<Clip>, target: number | undefined;
    if (d.mode === "move") {
      let start = clamp(c.start + delta, 0, 180 - (c.out - c.in));
      if (magnet && !e.altKey) {
        const result = snapTime(start, c.out - c.in, targets, 8 / zoom);
        start = clamp(result.value, 0, 180 - (c.out - c.in));
        target = result.target;
      }
      const kind = trackKind(c),
        rows = d.rows.filter((r) => r.kind === kind);
      const origin = rows.find((r) => r.number === clipTrack(c))!;
      const direction = kind === "audio" ? 1 : -1;
      const dy =
        e.clientY - d.y + (viewport.current?.scrollTop ?? 0) - d.scrollTop;
      const track = origin
        ? Math.round(clipTrack(c) + (direction * dy) / origin.height)
        : clipTrack(c);
      const group = project.clips.filter(
        (x) => x.id === c.id || (c.link && x.link === c.link),
      );
      const shift = clamp(
        track - clipTrack(c),
        1 - Math.min(...group.map(clipTrack)),
        MAX_TRACKS - Math.max(...group.map(clipTrack)),
      );
      patch = { start, track: clipTrack(c) + shift };
    } else if (d.mode === "in") {
      let edge = clamp(
        c.start + delta,
        Math.max(0, c.start - c.in),
        c.start + c.out - c.in - 0.01,
      );
      if (magnet && !e.altKey) {
        const result = snapTime(edge, 0, targets, 8 / zoom);
        if (
          result.value >= Math.max(0, c.start - c.in) &&
          result.value < c.start + c.out - c.in - 0.01
        ) {
          edge = result.value;
          target = result.target;
        }
      }
      patch = { start: edge, in: c.in + edge - c.start };
    } else {
      const source = assets.get(c.assetId)!.asset.duration;
      let out = clamp(
        c.out + delta,
        c.in + 0.01,
        Math.min(source, 180 - c.start + c.in),
      );
      if (magnet && !e.altKey) {
        const result = snapTime(c.start + out - c.in, 0, targets, 8 / zoom);
        const snappedOut = result.value - c.start + c.in;
        if (snappedOut > c.in + 0.01 && snappedOut <= source) {
          out = snappedOut;
          target = result.target;
        }
      }
      patch = { out };
    }
    d.patch = patch;
    setLive({ id: c.id, patch });
    setSnap(target);
  };
  const finish = () => {
    const d = drag.current;
    if (d && toolMode === "select" && Object.keys(d.patch).length) {
      if (d.mode === "move") onMove(d.clip.id, d.patch.start!, d.patch.track);
      else onTrim(d.clip.id, d.patch);
    }
    drag.current = null;
    setLive(undefined);
    setSnap(undefined);
  };
  const cancel = () => {
    drag.current = null;
    setLive(undefined);
    setSnap(undefined);
  };
  useEffect(() => {
    drag.current = null;
    setLive(undefined);
    setSnap(undefined);
  }, [toolMode]);
  return { drag, live, snap, begin, move, finish, cancel };
}
