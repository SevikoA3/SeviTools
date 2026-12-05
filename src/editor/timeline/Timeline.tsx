import { TimelineRuler } from "./TimelineRuler";
import { TimelineClip } from "./TimelineClip";
import { TrackControls } from "./TrackControls";
import { useClipDrag } from "./useClipDrag";
import { useEffect, useRef, useState, type DragEvent } from "react";
import {
  ZoomIn,
  ZoomOut,
  MousePointer2,
  Scissors,
  Music2,
  Film,
  Plus,
} from "lucide-react";
import { Button, IconButtonGroup } from "../../ui/primitives";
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
} from "../../core/project";
import { snapTime } from "../../core/snapping";
import type { LoadedAsset } from "../../media/assets";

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
  const interactions = useClipDrag({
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
  });
  const { drag, live, snap } = interactions;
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
          <TimelineRuler
            viewport={viewport}
            width={width}
            zoom={zoom}
            time={time}
            end={duration(project)}
            hasClips={hasClips}
            disabled={disabled}
            onSeek={onSeek}
          />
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
                <TrackControls
                  track={track}
                  name={name}
                  disabled={disabled}
                  onChange={(patch) =>
                    onTrackChange(track.kind, track.number, patch)
                  }
                />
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
                        <TimelineClip
                          key={c.id}
                          clip={c}
                          asset={a}
                          visible={visible}
                          offsetY={y}
                          dragging={live?.id === c.id}
                          isSelected={selected === c.id}
                          isLinkedSelection={Boolean(
                            selectedLink && c.link === selectedLink,
                          )}
                          zoom={zoom}
                          time={time}
                          disabled={disabled}
                          track={track}
                          toolMode={toolMode}
                          pointer={interactions}
                          onSelect={onSelect}
                          onSplit={onSplit}
                          onMove={onMove}
                          onTrim={onTrim}
                        />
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
