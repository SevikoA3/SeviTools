import type { RefObject } from "react";
import { RotateCcw } from "lucide-react";
import {
  editClip,
  type Clip,
  type Project,
  type Transform,
} from "../../core/project";
import { resizeFromDelta, type ResizeHandle } from "../../core/snapping";
import type { useTransformDrag } from "./useTransformDrag";

const resizeHandles: {
  handle: ResizeHandle;
  label: string;
  x: number;
  y: number;
}[] = [
  { handle: "nw", label: "top left", x: 0, y: 0 },
  { handle: "n", label: "top", x: 50, y: 0 },
  { handle: "ne", label: "top right", x: 100, y: 0 },
  { handle: "e", label: "right", x: 100, y: 50 },
  { handle: "se", label: "bottom right", x: 100, y: 100 },
  { handle: "s", label: "bottom", x: 50, y: 100 },
  { handle: "sw", label: "bottom left", x: 0, y: 100 },
  { handle: "w", label: "left", x: 0, y: 50 },
];

export function PreviewCanvas({
  project,
  projectRef,
  clip,
  busy,
  ratio,
  canvas,
  stageWidth,
  stageHeight,
  zoom,
  drag,
  pause,
  transform,
  commit,
}: {
  project: Project;
  projectRef: RefObject<Project>;
  clip?: Clip;
  busy: boolean;
  ratio: boolean;
  canvas: RefObject<HTMLCanvasElement | null>;
  stageWidth: number;
  stageHeight: number;
  zoom: number;
  drag: ReturnType<typeof useTransformDrag>;
  pause: () => void;
  transform: (patch: Partial<Transform>) => void;
  commit: (project: Project) => void;
}) {
  const {
    activeTransform,
    guides,
    contacts,
    angleSnap,
    begin,
    dragMove,
    endDrag,
    cancelDrag,
  } = drag;
  const isFitPreview = zoom === 1;
  const scale = isFitPreview ? 0.94 : zoom;
  const heightLimit = Math.min(540, stageHeight);
  const frameWidth =
    Math.min(stageWidth, (heightLimit * project.width) / project.height) *
    scale;
  const frameHeight =
    Math.min((stageWidth * project.height) / project.width, heightLimit) *
    scale;
  return (
    <div
      className={`preview-workspace ${isFitPreview ? "is-fit" : ""}`}
      style={{
        width: Math.max(stageWidth, frameWidth),
        height: Math.max(stageHeight, frameHeight),
      }}
    >
      <div
        className="canvas-frame"
        style={{
          aspectRatio: `${project.width}/${project.height}`,
          width: frameWidth,
        }}
      >
        <canvas ref={canvas} aria-label="Media composition preview" />
        {contacts.length > 0 && (
          <svg
            className="frame-contacts"
            viewBox={`0 0 ${project.width} ${project.height}`}
            preserveAspectRatio="none"
            aria-label="Media edge touches the frame corner"
          >
            {contacts.map((c, i) => (
              <g key={i}>
                <line
                  x1={c.from.x}
                  y1={c.from.y}
                  x2={c.to.x}
                  y2={c.to.y}
                  vectorEffect="non-scaling-stroke"
                />
                <circle
                  cx={c.corner.x}
                  cy={c.corner.y}
                  r={(5 * project.width) / frameWidth}
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            ))}
          </svg>
        )}
        {contacts.length > 0 && (
          <span className="frame-contact-label">Snap edge → frame corner</span>
        )}
        {guides.map((g, i) => (
          <div
            key={i}
            className={`snap-guide snap-guide-${g.axis}`}
            style={
              g.axis === "x"
                ? { left: `${(g.value / project.width) * 100}%` }
                : { top: `${(g.value / project.height) * 100}%` }
            }
          >
            <span>
              Snap {g.axis.toUpperCase()} {g.value.toFixed(1)} px
            </span>
          </div>
        ))}
        {angleSnap !== undefined && (
          <span className="snap-angle">Snap {angleSnap}°</span>
        )}
        {clip && clip.kind !== "audio" && activeTransform && (
          <div
            className={`transform-box ${isFitPreview ? "is-fit" : ""}`}
            style={{
              left: `${(activeTransform.x / project.width) * 100}%`,
              top: `${(activeTransform.y / project.height) * 100}%`,
              width: `${(activeTransform.width / project.width) * 100}%`,
              height: `${(activeTransform.height / project.height) * 100}%`,
              transform: `rotate(${activeTransform.rotation}deg)`,
            }}
            onPointerCancel={cancelDrag}
            onLostPointerCapture={cancelDrag}
          >
            <button
              type="button"
              className="transform-move"
              aria-label="Move media with the arrow keys"
              disabled={busy}
              onPointerDown={(e) => begin(e, "move")}
              onPointerMove={dragMove}
              onPointerUp={endDrag}
              onKeyDown={(e) => {
                if (busy) return;
                const delta = e.shiftKey ? 10 : 1;
                if (
                  ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
                    e.key,
                  )
                ) {
                  e.preventDefault();
                  transform({
                    x:
                      clip.transform.x +
                      (e.key === "ArrowRight"
                        ? delta
                        : e.key === "ArrowLeft"
                          ? -delta
                          : 0),
                    y:
                      clip.transform.y +
                      (e.key === "ArrowDown"
                        ? delta
                        : e.key === "ArrowUp"
                          ? -delta
                          : 0),
                  });
                }
              }}
            />
            {resizeHandles.map(({ handle, label, x, y }) => (
              <button
                type="button"
                key={handle}
                data-resize-handle={handle}
                className={`transform-handle resize-handle resize-${handle}`}
                aria-label={`Resize media ${label}`}
                style={{ left: `${x}%`, top: `${y}%` }}
                onPointerDown={(e) => begin(e, "resize", handle)}
                onPointerMove={dragMove}
                onPointerUp={endDrag}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (
                    busy ||
                    ![
                      "ArrowLeft",
                      "ArrowRight",
                      "ArrowUp",
                      "ArrowDown",
                    ].includes(e.key)
                  )
                    return;
                  e.preventDefault();
                  pause();
                  const delta = e.shiftKey ? 10 : 1;
                  const t = resizeFromDelta(
                    clip.transform,
                    e.key === "ArrowRight"
                      ? delta
                      : e.key === "ArrowLeft"
                        ? -delta
                        : 0,
                    e.key === "ArrowDown"
                      ? delta
                      : e.key === "ArrowUp"
                        ? -delta
                        : 0,
                    ratio || e.shiftKey,
                    handle,
                    e.shiftKey,
                  );
                  commit(
                    editClip(projectRef.current, clip.id, {
                      transform: t,
                    }),
                  );
                }}
              >
                <span />
              </button>
            ))}
            <button
              className="transform-handle rotate-handle"
              aria-label="Rotate media"
              onPointerDown={(e) => begin(e, "rotate")}
              onPointerMove={dragMove}
              onPointerUp={endDrag}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (
                  busy ||
                  !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
                    e.key,
                  )
                )
                  return;
                e.preventDefault();
                pause();
                transform({
                  rotation:
                    clip.transform.rotation +
                    (e.shiftKey ? 10 : 1) *
                      (["ArrowRight", "ArrowDown"].includes(e.key) ? 1 : -1),
                });
              }}
            >
              <RotateCcw size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
