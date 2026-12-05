import { useRef, useState, type RefObject } from "react";
import {
  editClip,
  type Clip,
  type Project,
  type Transform,
} from "../../core/project";
import {
  snapMove,
  snapResize,
  snapAngle,
  resizeFromDelta,
  type ResizeHandle,
  type Guide,
  type FrameContact,
} from "../../core/snapping";
import { visualClips } from "../../core/render";
import type { LoadedAsset } from "../../media/assets";
import { paint } from "../../media/preview";

export function useTransformDrag({
  clip,
  busy,
  pause,
  canvas,
  project,
  projectRef,
  ratio,
  time,
  magnet,
  assets,
  commit,
}: {
  clip?: Clip;
  busy: boolean;
  pause: () => void;
  canvas: RefObject<HTMLCanvasElement | null>;
  project: Project;
  projectRef: RefObject<Project>;
  ratio: boolean;
  time: number;
  magnet: boolean;
  assets: RefObject<Map<string, LoadedAsset>>;
  commit: (project: Project) => void;
}) {
  const [guides, setGuides] = useState<Guide[]>([]),
    [angleSnap, setAngleSnap] = useState<number>();
  const [contacts, setContacts] = useState<FrameContact[]>([]);
  const drag = useRef<{
      x: number;
      y: number;
      t: Transform;
      mode: "move" | "resize" | "rotate";
      handle: ResizeHandle;
      pointerId: number;
      clip: string;
      latest: Transform;
    } | null>(null),
    [liveTransform, setLiveTransform] = useState<Transform>();
  const activeTransform = liveTransform ?? clip?.transform;
  const begin = (
    e: React.PointerEvent<HTMLElement>,
    mode: "move" | "resize" | "rotate",
    handle: ResizeHandle = "se",
  ) => {
    if (!clip || busy || drag.current || e.button !== 0) return;
    // At small preview scales, 44px hit areas can overlap. The nearest visible
    // handle wins, not whichever button happened to paint last.
    if (mode === "resize") {
      const handles = [
        ...(e.currentTarget.parentElement?.querySelectorAll<HTMLElement>(
          "[data-resize-handle]",
        ) ?? []),
      ];
      let distance = Infinity;
      for (const element of handles) {
        const bounds = element.getBoundingClientRect();
        const next = Math.hypot(
          e.clientX - bounds.x - bounds.width / 2,
          e.clientY - bounds.y - bounds.height / 2,
        );
        if (next < distance) {
          distance = next;
          handle = element.dataset.resizeHandle as ResizeHandle;
        }
      }
    }
    e.preventDefault();
    e.stopPropagation();
    pause();
    if (
      e.currentTarget.hasPointerCapture(e.pointerId) ||
      e.nativeEvent.isTrusted
    )
      e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      t: clip.transform,
      mode,
      handle,
      pointerId: e.pointerId,
      clip: clip.id,
      latest: clip.transform,
    };
  };
  const dragMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId || !canvas.current) return;
    e.stopPropagation();
    const r = canvas.current.getBoundingClientRect(),
      dx = ((e.clientX - d.x) * project.width) / r.width,
      dy = ((e.clientY - d.y) * project.height) / r.height;
    let t = { ...d.t };
    if (d.mode === "move") {
      t.x += e.shiftKey && Math.abs(dy) > Math.abs(dx) ? 0 : dx;
      t.y += e.shiftKey && Math.abs(dx) >= Math.abs(dy) ? 0 : dy;
    } else if (d.mode === "resize") {
      t = resizeFromDelta(
        d.t,
        dx,
        dy,
        ratio || e.shiftKey,
        d.handle,
        e.shiftKey,
      );
    } else {
      const cx = r.left + ((d.t.x + d.t.width / 2) / project.width) * r.width,
        cy = r.top + ((d.t.y + d.t.height / 2) / project.height) * r.height;
      t.rotation =
        d.t.rotation +
        ((Math.atan2(e.clientY - cy, e.clientX - cx) -
          Math.atan2(d.y - cy, d.x - cx)) *
          180) /
          Math.PI;
      if (e.shiftKey) t.rotation = Math.round(t.rotation / 15) * 15;
    }
    const others = visualClips(project, time)
      .filter((c) => c.id !== d.clip)
      .map((c) => c.transform);
    setGuides([]);
    setContacts([]);
    setAngleSnap(undefined);
    if (magnet && !e.altKey) {
      if (d.mode === "rotate") {
        const angle = snapAngle(t.rotation);
        if (angle !== t.rotation) setAngleSnap(angle);
        t.rotation = angle;
      } else {
        const result =
          d.mode === "move"
            ? snapMove(
                t,
                project.width,
                project.height,
                others,
                (6 * project.width) / r.width,
                (6 * project.height) / r.height,
              )
            : snapResize(
                t,
                project.width,
                project.height,
                others,
                (6 * project.width) / r.width,
                (6 * project.height) / r.height,
                ratio || e.shiftKey,
                d.handle,
                e.shiftKey,
              );
        t = result.transform;
        setGuides(result.guides);
        if ("contacts" in result)
          setContacts(result.contacts as FrameContact[]);
        if (d.mode === "move" && e.shiftKey) {
          if (Math.abs(dx) >= Math.abs(dy)) {
            t.y = d.t.y;
            setGuides(result.guides.filter((g) => g.axis === "x"));
          } else {
            t.x = d.t.x;
            setGuides(result.guides.filter((g) => g.axis === "y"));
          }
        }
      }
    }
    d.latest = t;
    setLiveTransform(t);
    const p = editClip(projectRef.current, d.clip, { transform: t });
    void paint(canvas.current, p, assets.current, time);
  };
  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (drag.current?.pointerId !== e.pointerId) return;
    e.stopPropagation();
    if (drag.current)
      commit(
        editClip(projectRef.current, drag.current.clip, {
          transform: drag.current.latest,
        }),
      );
    clearDrag();
  };
  const cancelDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (drag.current?.pointerId !== e.pointerId) return;
    e.stopPropagation();
    clearDrag();
    if (canvas.current)
      void paint(canvas.current, projectRef.current, assets.current, time);
  };
  function clearDrag() {
    drag.current = null;
    setLiveTransform(undefined);
    setGuides([]);
    setContacts([]);
    setAngleSnap(undefined);
  }
  function cancelActiveDrag() {
    if (!drag.current) return false;
    clearDrag();
    if (canvas.current)
      void paint(canvas.current, projectRef.current, assets.current, time);
    return true;
  }
  return {
    begin,
    dragMove,
    endDrag,
    cancelDrag,
    cancelActiveDrag,
    activeTransform,
    guides,
    contacts,
    angleSnap,
  };
}
