import { useId, useRef, type KeyboardEvent } from "react";
import { clamp, type Clip } from "../core/project";
import type { LoadedAsset } from "../media/assets";
import { Waveform } from "../editor/timeline/ClipWaveform";

export interface AudioSelection {
  start: number;
  end: number;
}

export default function AudioWaveform({
  loaded,
  clip,
  selection,
  time,
  width,
  disabled,
  onChange,
}: {
  loaded: LoadedAsset;
  clip: Clip;
  selection: AudioSelection;
  time?: number;
  width?: number;
  disabled: boolean;
  onChange: (selection: AudioSelection) => void;
}) {
  const waveform = useRef<HTMLDivElement>(null),
    drag = useRef<{
      original: AudioSelection;
      x: number;
      width: number;
      edge: "start" | "end";
    } | null>(null),
    hintId = useId(),
    seconds = loaded.asset.duration,
    minimum = Math.min(0.01, clip.out - clip.in),
    percent = (value: number) => (value / seconds) * 100;
  const setEdge = (edge: "start" | "end", value: number) => {
    onChange({
      ...selection,
      [edge]:
        edge === "start"
          ? clamp(value, clip.in, selection.end - minimum)
          : clamp(value, selection.start + minimum, clip.out),
    });
  };
  const cancel = () => {
    if (drag.current) onChange(drag.current.original);
    drag.current = null;
  };
  const keyDown = (event: KeyboardEvent, edge: "start" | "end") => {
    event.stopPropagation();
    const keys = [
      "ArrowLeft",
      "ArrowRight",
      "ArrowUp",
      "ArrowDown",
      "PageUp",
      "PageDown",
      "Home",
      "End",
      "Escape",
    ];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    if (event.key === "Escape") return cancel();
    const step = event.shiftKey ? 0.1 : 0.01;
    let value = selection[edge];
    if (event.key === "Home") value = clip.in;
    else if (event.key === "End") value = clip.out;
    else if (event.key === "PageUp") value += 1;
    else if (event.key === "PageDown") value -= 1;
    else value += ["ArrowLeft", "ArrowDown"].includes(event.key) ? -step : step;
    setEdge(edge, Number(value.toFixed(4)));
  };
  const sourceTime =
    time === undefined ? undefined : clip.in + time - clip.start;
  return (
    <div className="audio-preview" style={{ width }}>
      <div className="audio-source-name" title={loaded.asset.name}>
        {loaded.asset.name}
      </div>
      <div className="audio-waveform-shell">
        <div className="audio-waveform" ref={waveform}>
          <Waveform loaded={loaded} />
          <div
            className="audio-range-shade"
            style={{ left: 0, width: `${percent(selection.start)}%` }}
          />
          <div
            className="audio-range-shade"
            style={{ left: `${percent(selection.end)}%`, right: 0 }}
          />
          <div
            className="audio-range-selected"
            style={{
              left: `${percent(selection.start)}%`,
              width: `${percent(selection.end - selection.start)}%`,
            }}
          />
          {sourceTime !== undefined &&
            sourceTime >= clip.in &&
            sourceTime <= clip.out && (
              <div
                className="audio-source-playhead"
                style={{ left: `${percent(sourceTime)}%` }}
                aria-hidden="true"
              />
            )}
          {(["start", "end"] as const).map((edge) => (
            <button
              key={edge}
              type="button"
              role="slider"
              aria-label={`Selection ${edge}`}
              aria-valuemin={
                edge === "start" ? clip.in : selection.start + minimum
              }
              aria-valuemax={
                edge === "start" ? selection.end - minimum : clip.out
              }
              aria-valuenow={selection[edge]}
              aria-valuetext={`${selection[edge].toFixed(3)} seconds in source`}
              aria-describedby={hintId}
              disabled={disabled}
              className={`audio-range-handle audio-range-${edge}`}
              style={{ left: `${percent(selection[edge])}%` }}
              onKeyDown={(event) => keyDown(event, edge)}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                const rect = waveform.current!.getBoundingClientRect();
                drag.current = {
                  original: selection,
                  x: event.clientX,
                  width: rect.width,
                  edge,
                };
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                const current = drag.current;
                if (!current) return;
                setEdge(
                  current.edge,
                  current.original[current.edge] +
                    ((event.clientX - current.x) / current.width) * seconds,
                );
              }}
              onPointerUp={() => {
                drag.current = null;
              }}
              onPointerCancel={cancel}
              onLostPointerCapture={cancel}
            >
              <span aria-hidden="true">Ⅱ</span>
            </button>
          ))}
        </div>
        <div className="audio-source-ruler mono" aria-hidden="true">
          {[0, 0.25, 0.5, 0.75, 1].map((position) => (
            <span key={position}>{(seconds * position).toFixed(1)}s</span>
          ))}
        </div>
      </div>
      <p className="audio-selection-summary mono">
        Selected {selection.start.toFixed(2)}–{selection.end.toFixed(2)} s ·{" "}
        {(selection.end - selection.start).toFixed(2)} s
      </p>
      <p id={hintId} className="audio-range-hint small muted-text">
        Drag the handles or use arrow keys. Use the time fields for exact
        values. Escape cancels a drag.
      </p>
    </div>
  );
}
