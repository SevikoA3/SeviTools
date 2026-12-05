import { useRef, type RefObject } from "react";
import { clamp } from "../../core/project";

export function TimelineRuler({
  viewport,
  width,
  zoom,
  time,
  end,
  hasClips,
  disabled,
  onSeek,
}: {
  viewport: RefObject<HTMLDivElement | null>;
  width: number;
  zoom: number;
  time: number;
  end: number;
  hasClips: boolean;
  disabled: boolean;
  onSeek: (time: number) => void;
}) {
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
  const tick =
    [1, 2, 5, 10, 15, 30, 60].find((step) => step * zoom >= 64) ?? 60;
  const seekAtPointer = (clientX: number) => {
    const content = viewport.current?.querySelector(".timeline-content");
    if (content)
      onSeek(
        clamp(
          (clientX - content.getBoundingClientRect().left - 128) / zoom,
          0,
          end,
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
  return (
    <>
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
            aria-valuemax={end}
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
                    ? end
                    : clamp(
                        time +
                          (["ArrowRight", "ArrowUp"].includes(e.key) ? 1 : -1) *
                            (e.shiftKey ? 1 : 0.1),
                        0,
                        end,
                      ),
              );
            }}
          />
        </div>
      )}
    </>
  );
}
