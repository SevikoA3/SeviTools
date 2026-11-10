import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";
import {
  ZoomIn,
  ZoomOut,
  MousePointer2,
  Scissors,
  Music2,
  Film,
  Link2,
  Plus,
  Volume2,
  VolumeX,
  Eye,
  EyeOff,
} from "lucide-react";
import { Button, IconButtonGroup } from "./primitives";
import {
  duration,
  clamp,
  tracksFor,
  clipTrack,
  trackKind,
  editClip,
  MAX_TRACKS,
  type TrackKind,
  type Track,
  type Project,
  type Clip,
} from "../core/project";
import { snapTime, timelineTargets } from "../core/snapping";
import type { LoadedAsset } from "../media/assets";
import { waveformPeaks } from "../core/waveform";

export const Waveform = memo(function Waveform({
  loaded,
  sourceIn = 0,
  sourceOut,
}: {
  loaded?: LoadedAsset;
  sourceIn?: number;
  sourceOut?: number;
}) {
  const element = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(160);
  const pcm = loaded?.pcm;
  useEffect(() => {
    const svg = element.current;
    if (!svg) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(1, Math.ceil(entry.contentRect.width))),
    );
    observer.observe(svg);
    return () => observer.disconnect();
  }, [pcm]);
  const path = useMemo(() => {
    if (!pcm?.channels[0]) return "";
    const first = Math.floor(sourceIn * pcm.rate),
      last = Math.ceil(
        (sourceOut ?? pcm.channels[0].length / pcm.rate) * pcm.rate,
      ),
      peaks = waveformPeaks(pcm, first, last, width);
    let top = "M0,40",
      bottom = "";
    for (let i = 0; i < peaks.length; i++) {
      top += `L${i},${(40 - peaks[i] * 36).toFixed(3)}`;
      const reverse = peaks.length - i - 1;
      bottom += `L${reverse},${(40 + peaks[reverse] * 36).toFixed(3)}`;
    }
    return `${top}${bottom}Z`;
  }, [pcm, sourceIn, sourceOut, width]);
  if (!pcm) return null;
  return (
    <svg
      ref={element}
      className="waveform"
      viewBox={`0 0 ${width} 80`}
      preserveAspectRatio="none"
      aria-label="Source audio waveform"
      role="img"
    >
      <path
        d={path}
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="0.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
});
export interface TimelineDropTarget {
  start: number;
  kind: TrackKind;
  track: number;
}
export function Timeline({
  project,
  assets,
  selected,
  time,
  onSelect,
  onSeek,
  onMove,
  onTrim,
  onAddTrack,
  onTrackChange,
  onSplit,
  toolMode,
  onToolModeChange,
  onFileDrop,
  magnet,
  disabled = false,
}: {
  project: Project;
  assets: Map<string, LoadedAsset>;
  selected?: string;
  time: number;
  onSelect: (id: string) => void;
  onSeek: (t: number) => void;
  onMove: (id: string, start: number, track?: number) => void;
  onTrim: (id: string, patch: Partial<Clip>) => void;
  onAddTrack: (kind: TrackKind) => void;
  onTrackChange: (
    kind: TrackKind,
    number: number,
    patch: Partial<Pick<Track, "gain" | "muted">>,
  ) => void;
  onSplit: (id: string, time: number) => void;
  toolMode: "select" | "razor";
  onToolModeChange: (mode: "select" | "razor") => void;
  onFileDrop: (files: File[], destination: TimelineDropTarget) => void;
  magnet: boolean;
  disabled?: boolean;
}) {
  const [zoom, setZoom] = useState(36);
  const [fileDrop, setFileDrop] = useState<TimelineDropTarget>();
  useEffect(() => {
    if (disabled) setFileDrop(undefined);
  }, [disabled]);
  const [height, setHeight] = useState<number>();
  const [maxHeight, setMaxHeight] = useState(480);
  const viewport = useRef<HTMLDivElement>(null);
  const navigation = useRef<
    | {
        id: number;
        x: number;
        grabOffset: number;
        scrollLeft: number;
        mode: "pan" | "seek";
      }
    | undefined
  >(undefined);
  const heightDrag = useRef<
    | { id: number; y: number; height: number; previous: number | undefined }
    | undefined
  >(undefined);
  useEffect(() => {
    const measure = () => {
      const scroll = viewport.current,
        section = scroll?.parentElement,
        grid = section?.parentElement;
      if (!scroll || !section || !grid) return;
      const chrome =
        section.getBoundingClientRect().height -
        scroll.getBoundingClientRect().height;
      const available =
        window.innerWidth > 860
          ? grid.getBoundingClientRect().height - chrome - 12 - 200
          : window.innerHeight * 0.55;
      setMaxHeight(Math.max(128, Math.min(640, Math.floor(available))));
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (viewport.current?.parentElement)
      observer.observe(viewport.current.parentElement);
    if (viewport.current?.parentElement?.parentElement)
      observer.observe(viewport.current.parentElement.parentElement);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [project.clips.length]);
  const [viewportWidth, setViewportWidth] = useState(0);
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setViewportWidth(entry.contentRect.width),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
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
  const hasClips = project.clips.length > 0;
  const selectedLink = project.clips.find((c) => c.id === selected)?.link;
  const tracks = tracksFor(project);
  const orderedTracks = [
    ...tracks
      .filter((t) => t.kind === "video")
      .sort((a, b) => b.number - a.number),
    ...tracks
      .filter((t) => t.kind === "audio")
      .sort((a, b) => a.number - b.number),
  ];
  const liveProject = live ? editClip(project, live.id, live.patch) : project;
  const end = Math.max(20, duration(project) + 2),
    width = Math.max(viewportWidth - 128, hasClips ? end * zoom : 0, 1);
  const tick =
    [1, 2, 5, 10, 15, 30, 60].find((step) => step * zoom >= 64) ?? 60;
  const seekAtPointer = (clientX: number) => {
    const content = viewport.current?.querySelector(".timeline-content");
    if (content)
      onSeek(
        clamp(
          (clientX - content.getBoundingClientRect().left - 128) / zoom,
          0,
          duration(project),
        ),
      );
  };
  const beginNavigation = (e: React.PointerEvent<HTMLElement>) => {
    if (disabled || !hasClips || (e.button !== 0 && e.button !== 1)) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const mode = e.button === 1 || e.shiftKey ? "pan" : "seek";
    const content = viewport.current?.querySelector(".timeline-content");
    const grabOffset =
      content && e.currentTarget.classList.contains("playhead-handle")
        ? e.clientX - (content.getBoundingClientRect().left + 128 + time * zoom)
        : 0;
    navigation.current = {
      id: e.pointerId,
      x: e.clientX,
      grabOffset,
      scrollLeft: viewport.current?.scrollLeft ?? 0,
      mode,
    };
    if (mode === "seek") seekAtPointer(e.clientX - grabOffset);
  };
  const moveNavigation = (e: React.PointerEvent<HTMLElement>) => {
    const d = navigation.current;
    if (d?.id !== e.pointerId || !viewport.current) return;
    if (d.mode === "pan")
      viewport.current.scrollLeft = d.scrollLeft - (e.clientX - d.x);
    else seekAtPointer(e.clientX - d.grabOffset);
  };
  const endNavigation = (e: React.PointerEvent<HTMLElement>) => {
    if (navigation.current?.id !== e.pointerId) return;
    moveNavigation(e);
    navigation.current = undefined;
  };
  const cancelNavigation = () => {
    navigation.current = undefined;
  };
  const fileTime = (event: DragEvent<HTMLDivElement>) => {
    let start = clamp(
      (event.clientX - event.currentTarget.getBoundingClientRect().left) / zoom,
      0,
      180,
    );
    if (magnet && !event.altKey)
      start = snapTime(
        start,
        0,
        [
          0,
          time,
          ...project.clips.flatMap((clip) => [
            clip.start,
            clip.start + clip.out - clip.in,
          ]),
        ],
        8 / zoom,
      ).value;
    return Math.round(clamp(start, 0, 180) * 1000) / 1000;
  };
  const isFileDrop = (event: DragEvent) =>
    Array.from(event.dataTransfer.types).includes("Files");
  return (
    <section
      className={`timeline panel ${toolMode === "razor" ? "razor-mode" : ""}`}
      aria-label="Video and audio timeline"
    >
      <div
        className="timeline-resizer"
        role="separator"
        aria-label="Timeline height"
        aria-orientation="horizontal"
        tabIndex={disabled ? -1 : 0}
        aria-valuemin={128}
        aria-valuemax={maxHeight}
        aria-valuenow={Math.min(maxHeight, height ?? 184)}
        aria-valuetext={`${Math.min(maxHeight, height ?? 184)} pixels; Up arrow increases height, Down arrow decreases it`}
        title="Drag up to make the timeline taller. Use Up/Down arrows to change its height and Home for minimum height."
        onPointerDown={(e) => {
          if (disabled || e.button !== 0) return;
          e.preventDefault();
          if (e.nativeEvent.isTrusted)
            e.currentTarget.setPointerCapture(e.pointerId);
          heightDrag.current = {
            id: e.pointerId,
            y: e.clientY,
            height: viewport.current?.clientHeight ?? 184,
            previous: height,
          };
        }}
        onPointerMove={(e) => {
          const d = heightDrag.current;
          if (d?.id === e.pointerId)
            setHeight(clamp(d.height + d.y - e.clientY, 128, maxHeight));
        }}
        onPointerUp={(e) => {
          if (heightDrag.current?.id === e.pointerId)
            heightDrag.current = undefined;
        }}
        onPointerCancel={() => {
          if (heightDrag.current) setHeight(heightDrag.current.previous);
          heightDrag.current = undefined;
        }}
        onLostPointerCapture={() => {
          if (heightDrag.current) setHeight(heightDrag.current.previous);
          heightDrag.current = undefined;
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (["ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) {
            e.preventDefault();
            e.stopPropagation();
            setHeight((h) =>
              e.key === "Home"
                ? 128
                : e.key === "End"
                  ? maxHeight
                  : clamp(
                      (h ?? viewport.current?.clientHeight ?? 184) +
                        (e.key === "ArrowUp" ? 20 : -20),
                      128,
                      maxHeight,
                    ),
            );
          }
          if (e.key === "Escape" && heightDrag.current) {
            setHeight(heightDrag.current.previous);
            heightDrag.current = undefined;
          }
        }}
      >
        <span />
      </div>
      <header className="panel-head">
        <span className="timeline-heading">
          <strong>Timeline</strong>{" "}
          <small>
            {hasClips
              ? `${project.clips.length} clips · ${duration(project).toFixed(2)} s`
              : "No media yet"}
          </small>
        </span>
        <div
          className="timeline-track-actions"
          role="group"
          aria-label="Add track"
        >
          {project.kind === "video" && (
            <Button
              aria-label="Add video track"
              title="Add video track above"
              disabled={
                disabled ||
                tracks.filter((t) => t.kind === "video").length >= MAX_TRACKS
              }
              onClick={() => onAddTrack("video")}
            >
              <Plus size={14} />
              <Film size={16} />
              <span>Video</span>
            </Button>
          )}
          <Button
            aria-label="Add audio track"
            title="Add audio track below"
            disabled={
              disabled ||
              tracks.filter((t) => t.kind === "audio").length >= MAX_TRACKS
            }
            onClick={() => onAddTrack("audio")}
          >
            <Plus size={14} />
            <Music2 size={16} />
            <span>Audio</span>
          </Button>
        </div>
        <IconButtonGroup label="Zoom timeline">
          <Button
            variant="ghost"
            aria-label="Zoom out timeline"
            disabled={disabled || !hasClips || zoom <= 8}
            onClick={() => setZoom((z) => Math.max(8, z / 1.5))}
          >
            <ZoomOut size={17} />
          </Button>
          <span className="mono timeline-zoom">
            {Math.round((zoom / 36) * 100)}%
          </span>
          <Button
            variant="ghost"
            aria-label="Zoom in timeline"
            disabled={disabled || !hasClips || zoom >= 180}
            onClick={() => setZoom((z) => Math.min(180, z * 1.5))}
          >
            <ZoomIn size={17} />
          </Button>
        </IconButtonGroup>
        <IconButtonGroup label="Timeline tools">
          <Button
            variant="ghost"
            aria-label="Selection tool (V)"
            aria-pressed={toolMode === "select"}
            title="Selection tool (V)"
            disabled={disabled}
            onClick={() => onToolModeChange("select")}
          >
            <MousePointer2 size={17} />
          </Button>
          <Button
            variant="ghost"
            aria-label="Razor tool (C)"
            aria-pressed={toolMode === "razor"}
            title="Razor tool (C)"
            disabled={disabled}
            onClick={() => onToolModeChange("razor")}
          >
            <Scissors size={17} />
          </Button>
        </IconButtonGroup>
      </header>
      <div
        className="timeline-scroll"
        onDragOver={(event) => {
          if (!isFileDrop(event)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = disabled ? "none" : "copy";
        }}
        onDrop={(event) => {
          if (isFileDrop(event)) event.preventDefault();
          setFileDrop(undefined);
        }}
        role="region"
        ref={viewport}
        style={
          height === undefined
            ? undefined
            : {
                height: clamp(height, 128, maxHeight),
                maxHeight: clamp(height, 128, maxHeight),
              }
        }
        tabIndex={hasClips ? 0 : undefined}
        aria-label="Tracks, scroll horizontally to see more time"
      >
        <div
          className="timeline-content"
          style={{ width: width + 128, minWidth: "100%" }}
        >
          <div className="timeline-track-heading">TRACK</div>
          <div
            className="timeline-ruler"
            style={{ marginLeft: 128, width }}
            title="Drag to seek. Shift-drag or middle-drag to scroll the timeline."
            onPointerDown={beginNavigation}
            onPointerMove={moveNavigation}
            onPointerUp={endNavigation}
            onPointerCancel={cancelNavigation}
            onLostPointerCapture={cancelNavigation}
          >
            {Array.from(
              { length: Math.max(1, Math.ceil((width - 32) / (tick * zoom))) },
              (_, i) => (
                <span key={i} style={{ left: i * tick * zoom }}>
                  {i * tick}s
                </span>
              ),
            )}
          </div>
          {hasClips && (
            <div className="playhead" style={{ left: 128 + time * zoom }}>
              <button
                type="button"
                className="playhead-handle"
                role="slider"
                aria-label="Timeline playhead"
                aria-valuemin={0}
                aria-valuemax={duration(project)}
                aria-valuenow={time}
                aria-valuetext={`${time.toFixed(3)} seconds`}
                disabled={disabled}
                title="Drag to seek; Left/Right to step, Home/End to jump"
                onPointerDown={beginNavigation}
                onPointerMove={moveNavigation}
                onPointerUp={endNavigation}
                onPointerCancel={cancelNavigation}
                onLostPointerCapture={cancelNavigation}
                onKeyDown={(e) => {
                  if (
                    ![
                      "ArrowLeft",
                      "ArrowRight",
                      "ArrowUp",
                      "ArrowDown",
                      "Home",
                      "End",
                    ].includes(e.key)
                  )
                    return;
                  e.preventDefault();
                  e.stopPropagation();
                  onSeek(
                    e.key === "Home"
                      ? 0
                      : e.key === "End"
                        ? duration(project)
                        : clamp(
                            time +
                              (["ArrowRight", "ArrowUp"].includes(e.key)
                                ? 1
                                : -1) *
                                (e.shiftKey ? 1 : 0.1),
                            0,
                            duration(project),
                          ),
                  );
                }}
              />
            </div>
          )}
          {snap !== undefined && (
            <div className="timeline-snap" style={{ left: 128 + snap * zoom }}>
              <span>Snap {snap.toFixed(3)} s</span>
            </div>
          )}
          {orderedTracks.map((track) => {
            const name = `${track.kind === "audio" ? "A" : "V"}${track.number}`;
            return (
              <div
                className="timeline-row"
                key={`${track.kind}-${track.number}`}
                data-track-kind={track.kind}
                data-track-number={track.number}
              >
                <div className="track-label">
                  <span className="track-name">
                    {track.kind === "audio" ? (
                      <Music2 size={15} />
                    ) : (
                      <Film size={15} />
                    )}
                    <strong>{name}</strong>
                  </span>
                  <Button
                    className="track-mute"
                    variant="ghost"
                    aria-label={
                      track.kind === "audio"
                        ? `Mute track ${name}`
                        : `Hide track ${name}`
                    }
                    title={
                      track.kind === "audio" ? `Mute ${name}` : `Hide ${name}`
                    }
                    aria-pressed={track.muted}
                    disabled={disabled}
                    onClick={() =>
                      onTrackChange(track.kind, track.number, {
                        muted: !track.muted,
                      })
                    }
                  >
                    {track.kind === "audio" ? (
                      track.muted ? (
                        <VolumeX size={16} />
                      ) : (
                        <Volume2 size={16} />
                      )
                    ) : track.muted ? (
                      <EyeOff size={16} />
                    ) : (
                      <Eye size={16} />
                    )}
                  </Button>
                  {track.kind === "audio" && (
                    <input
                      aria-label={`Volume track ${name}`}
                      title={`Volume ${name}: ${Math.round(track.gain * 100)}%`}
                      type="range"
                      min={0}
                      max={2}
                      step={0.01}
                      value={track.gain}
                      disabled={disabled}
                      onChange={(e) =>
                        onTrackChange("audio", track.number, {
                          gain: Number(e.target.value),
                        })
                      }
                    />
                  )}
                </div>
                <div
                  className={`track-lane ${fileDrop?.kind === track.kind && fileDrop.track === track.number ? "file-drop-track" : ""}`}
                  title={`Drop ${track.kind === "audio" ? "audio" : "video or image"} files here at the pointer time. Existing clips are not overwritten.`}
                  onDragOver={(event) => {
                    if (!isFileDrop(event)) return;
                    event.preventDefault();
                    if (disabled) return;
                    const start = fileTime(event);
                    setFileDrop((previous) =>
                      previous?.start === start &&
                      previous.kind === track.kind &&
                      previous.track === track.number
                        ? previous
                        : { start, kind: track.kind, track: track.number },
                    );
                  }}
                  onDragLeave={(event) => {
                    if (
                      !event.currentTarget.contains(
                        event.relatedTarget as Node | null,
                      )
                    )
                      setFileDrop(undefined);
                  }}
                  onDrop={(event) => {
                    if (!isFileDrop(event)) return;
                    event.preventDefault();
                    event.stopPropagation();
                    setFileDrop(undefined);
                    if (!disabled)
                      onFileDrop(Array.from(event.dataTransfer.files), {
                        start: fileTime(event),
                        kind: track.kind,
                        track: track.number,
                      });
                  }}
                >
                  {fileDrop?.kind === track.kind &&
                    fileDrop.track === track.number && (
                      <div
                        className="timeline-file-drop"
                        style={{ left: fileDrop.start * zoom }}
                      >
                        <span>
                          Drop at {fileDrop.start.toFixed(3)} s · {name}
                        </span>
                      </div>
                    )}
                  {project.clips
                    .filter(
                      (c) =>
                        trackKind(c) === track.kind &&
                        clipTrack(c) === track.number,
                    )
                    .map((c) => {
                      const a = assets.get(c.assetId),
                        visible = liveProject.clips.find((x) => x.id === c.id)!;
                      const moving = live && visible.track !== c.track;
                      const row = drag.current?.rows.find(
                        (r) =>
                          r.kind === track.kind && r.number === track.number,
                      );
                      const y = moving
                        ? (clipTrack(visible) - clipTrack(c)) *
                          (track.kind === "audio" ? 1 : -1) *
                          (row?.height ?? 72)
                        : 0;
                      return (
                        <div
                          className="timeline-clip-group"
                          key={c.id}
                          style={{
                            transform: y ? `translateY(${y}px)` : undefined,
                            zIndex: live?.id === c.id ? 6 : undefined,
                          }}
                        >
                          <button
                            type="button"
                            disabled={disabled}
                            data-kind={c.kind}
                            data-track={clipTrack(visible)}
                            aria-label={`${c.kind}: ${a?.asset.name ?? "clip"}`}
                            aria-pressed={
                              selected === c.id ||
                              Boolean(selectedLink && c.link === selectedLink)
                            }
                            className={`timeline-clip ${c.muted || track.muted ? "muted-clip" : ""}`}
                            style={{
                              left: visible.start * zoom,
                              width: Math.max(
                                44,
                                (visible.out - visible.in) * zoom,
                              ),
                            }}
                            onClick={(e) => {
                              // Keyboard activation cuts at the playhead. Pointer
                              // cuts happen on press and must not fire again here.
                              if (toolMode === "razor" && e.detail === 0)
                                onSplit(c.id, time);
                              else if (toolMode === "select") onSelect(c.id);
                            }}
                            onPointerDown={(e) => {
                              if (toolMode !== "razor") {
                                begin(e, c, "move");
                                return;
                              }
                              if (disabled || e.button !== 0) return;
                              e.stopPropagation();
                              onSelect(c.id);
                              const bounds =
                                e.currentTarget.getBoundingClientRect();
                              onSplit(
                                c.id,
                                c.start +
                                  clamp(
                                    (e.clientX - bounds.left) / zoom,
                                    0,
                                    c.out - c.in,
                                  ),
                              );
                            }}
                            onPointerMove={move}
                            onPointerUp={finish}
                            onPointerCancel={cancel}
                            onKeyDown={(e) => {
                              if (
                                e.key === "ArrowLeft" ||
                                e.key === "ArrowRight"
                              ) {
                                e.preventDefault();
                                onMove(
                                  c.id,
                                  Math.max(
                                    0,
                                    c.start +
                                      (e.key === "ArrowRight" ? 1 : -1) *
                                        (e.shiftKey ? 1 : 0.1),
                                  ),
                                );
                              }
                              if (
                                e.key === "ArrowUp" ||
                                e.key === "ArrowDown"
                              ) {
                                e.preventDefault();
                                e.stopPropagation();
                                onMove(
                                  c.id,
                                  c.start,
                                  clipTrack(c) +
                                    (e.key === "ArrowDown" ? 1 : -1) *
                                      (track.kind === "audio" ? 1 : -1),
                                );
                              }
                            }}
                          >
                            <span>
                              {c.muted ? "Mute · " : ""}
                              {c.link && <Link2 size={12} />} {a?.asset.name}
                            </span>
                            {c.kind === "audio" && (
                              <Waveform
                                loaded={a}
                                sourceIn={visible.in}
                                sourceOut={visible.out}
                              />
                            )}
                          </button>
                          {selected === c.id && toolMode === "select" && (
                            <>
                              <button
                                className="trim-handle trim-in"
                                disabled={disabled}
                                aria-label="Trim clip start"
                                style={{ left: visible.start * zoom }}
                                onPointerDown={(e) => begin(e, c, "in")}
                                onPointerMove={move}
                                onPointerUp={finish}
                                onPointerCancel={cancel}
                                onKeyDown={(e) => {
                                  if (
                                    e.key === "ArrowRight" &&
                                    c.out - c.in > 0.11
                                  )
                                    onTrim(c.id, {
                                      start: c.start + 0.1,
                                      in: c.in + 0.1,
                                    });
                                  if (
                                    e.key === "ArrowLeft" &&
                                    c.in >= 0.1 &&
                                    c.start >= 0.1
                                  )
                                    onTrim(c.id, {
                                      start: c.start - 0.1,
                                      in: c.in - 0.1,
                                    });
                                }}
                              >
                                <span />
                              </button>
                              <button
                                className="trim-handle trim-out"
                                disabled={disabled}
                                aria-label="Trim clip end"
                                style={{
                                  left:
                                    (visible.start + visible.out - visible.in) *
                                      zoom -
                                    44,
                                }}
                                onPointerDown={(e) => begin(e, c, "out")}
                                onPointerMove={move}
                                onPointerUp={finish}
                                onPointerCancel={cancel}
                                onKeyDown={(e) => {
                                  if (
                                    e.key === "ArrowLeft" &&
                                    c.out - c.in > 0.11
                                  )
                                    onTrim(c.id, { out: c.out - 0.1 });
                                  if (
                                    e.key === "ArrowRight" &&
                                    c.out + 0.1 <= a!.asset.duration
                                  )
                                    onTrim(c.id, { out: c.out + 0.1 });
                                }}
                              >
                                <span />
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            );
          })}
          {live?.patch.track !== undefined && (
            <div className="track-drop-feedback" role="status">
              Move →{" "}
              {trackKind(project.clips.find((c) => c.id === live.id)!) ===
              "audio"
                ? "A"
                : "V"}
              {live.patch.track}
              {liveProject.clips.find((c) => c.id === live.id)?.link
                ? " · linked pair moves too"
                : ""}
              . A new track will be created on release.
            </div>
          )}
        </div>
      </div>
      {hasClips && (
        <details className="timeline-hint">
          <summary>How to edit the timeline</summary>
          <p>
            Press C for Razor and click a video or audio clip to split it at
            that position. Linked video and audio split together. Press V for
            Selection to move or trim clips. Ctrl/Cmd+B splits the selected clip
            at the playhead; Enter on a focused clip in Razor mode does the
            same. Drag the playhead or ruler to seek. Shift-drag or middle-drag
            the ruler, or use the bottom scrollbar, to scroll without seeking.
            Drag clips horizontally to change time and vertically to move
            between tracks. Drag beyond the outermost track to create a track
            automatically. V1/V2 move upward and A1/A2 downward; linked pairs
            move by the same track offset. With a clip focused, Up/Down arrows
            also move it between tracks. Track volume and mute apply to every
            clip on that track; clip mute remains independent. Drag an edge to
            trim.
          </p>
        </details>
      )}
    </section>
  );
}
