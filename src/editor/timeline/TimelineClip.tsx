import { Link2 } from "lucide-react";
import { clamp, clipTrack, type Clip, type Track } from "../../core/project";
import type { LoadedAsset } from "../../media/assets";
import { Waveform } from "./ClipWaveform";
import type { useClipDrag } from "./useClipDrag";

export function TimelineClip({
  clip: c,
  asset: a,
  visible,
  offsetY: y,
  dragging,
  isSelected,
  isLinkedSelection,
  zoom,
  time,
  disabled,
  track,
  toolMode,
  pointer,
  onSelect,
  onSplit,
  onMove,
  onTrim,
}: {
  clip: Clip;
  asset?: LoadedAsset;
  visible: Clip;
  offsetY: number;
  dragging: boolean;
  isSelected: boolean;
  isLinkedSelection: boolean;
  zoom: number;
  time: number;
  disabled: boolean;
  track: Track;
  toolMode: "select" | "razor";
  pointer: Pick<
    ReturnType<typeof useClipDrag>,
    "begin" | "move" | "finish" | "cancel"
  >;
  onSelect: (id: string) => void;
  onSplit: (id: string, time: number) => void;
  onMove: (id: string, start: number, track?: number) => void;
  onTrim: (id: string, patch: Partial<Clip>) => void;
}) {
  const { begin, move, finish, cancel } = pointer;
  return (
    <div
      className="timeline-clip-group"

      style={{
        transform: y ? `translateY(${y}px)` : undefined,
        zIndex: dragging ? 6 : undefined,
      }}
    >
      <button
        type="button"
        disabled={disabled}
        data-kind={c.kind}
        data-track={clipTrack(visible)}
        aria-label={`${c.kind}: ${a?.asset.name ?? "clip"}`}
        aria-pressed={isSelected || isLinkedSelection}
        className={`timeline-clip ${c.muted || track.muted ? "muted-clip" : ""}`}
        style={{
          left: visible.start * zoom,
          width: Math.max(44, (visible.out - visible.in) * zoom),
        }}
        onClick={(e) => {
          // Keyboard activation cuts at the playhead. Pointer
          // cuts happen on press and must not fire again here.
          if (toolMode === "razor" && e.detail === 0) onSplit(c.id, time);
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
          const bounds = e.currentTarget.getBoundingClientRect();
          onSplit(
            c.id,
            c.start + clamp((e.clientX - bounds.left) / zoom, 0, c.out - c.in),
          );
        }}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={cancel}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            onMove(
              c.id,
              Math.max(
                0,
                c.start +
                  (e.key === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 1 : 0.1),
              ),
            );
          }
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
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
          <Waveform loaded={a} sourceIn={visible.in} sourceOut={visible.out} />
        )}
      </button>
      {isSelected && toolMode === "select" && (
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
              if (e.key === "ArrowRight" && c.out - c.in > 0.11)
                onTrim(c.id, {
                  start: c.start + 0.1,
                  in: c.in + 0.1,
                });
              if (e.key === "ArrowLeft" && c.in >= 0.1 && c.start >= 0.1)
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
              left: (visible.start + visible.out - visible.in) * zoom - 44,
            }}
            onPointerDown={(e) => begin(e, c, "out")}
            onPointerMove={move}
            onPointerUp={finish}
            onPointerCancel={cancel}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" && c.out - c.in > 0.11)
                onTrim(c.id, { out: c.out - 0.1 });
              if (e.key === "ArrowRight" && c.out + 0.1 <= a!.asset.duration)
                onTrim(c.id, { out: c.out + 0.1 });
            }}
          >
            <span />
          </button>
        </>
      )}
    </div>
  );
}
