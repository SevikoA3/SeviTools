import { useEffect, useRef, type RefObject } from "react";
import type { Project } from "../../core/project";
import type { LoadedAsset } from "../../media/assets";
import {
  paint,
  type PreviewClock,
  type SequentialPreviewFrames,
} from "../../media/preview";

export function useEditorPreview({
  project,
  playing,
  assetVersion,
  time,
  timeRef,
  setTime,
  canvas,
  clock,
  sequentialPreview,
  assets,
  announce,
}: {
  project: Project;
  playing: boolean;
  assetVersion: number;
  time: number;
  timeRef: RefObject<number>;
  setTime: (time: number) => void;
  canvas: RefObject<HTMLCanvasElement | null>;
  clock: RefObject<PreviewClock>;
  sequentialPreview: RefObject<SequentialPreviewFrames>;
  assets: RefObject<Map<string, LoadedAsset>>;
  announce: (message: string, error?: boolean) => void;
}) {
  const renderTime = playing ? -1 : time;
  const requestPreview = useRef<() => void>(() => {});
  useEffect(() => {
    let stopped = false,
      raf = 0,
      rendering = false,
      pending = false;
    const render = async () => {
      if (stopped || (project.kind !== "audio" && !canvas.current)) return;
      if (rendering) {
        pending = true;
        return;
      }
      cancelAnimationFrame(raf);
      rendering = true;
      const t = playing ? clock.current.time : timeRef.current;
      if (playing) setTime(t);
      try {
        if (project.kind !== "audio")
          await paint(
            canvas.current!,
            project,
            assets.current,
            t,
            false,
            () => !stopped,
            playing
              ? (clip, asset, source) =>
                  sequentialPreview.current.get(clip, asset, source)
              : undefined,
          );
      } catch {
        if (!stopped)
          announce("Preview decoding failed. Try another timestamp.", true);
      }
      rendering = false;
      if (!stopped && (playing || pending)) {
        pending = false;
        raf = requestAnimationFrame(render);
      }
    };
    const resume = () => {
      if (document.visibilityState !== "hidden") void render();
    };
    // Keep one decode running while scrubbing. Coalesce pointer updates instead
    // of abandoning every frame before it can reach the preview.
    const request = () => {
      if (rendering) pending = true;
      else {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(render);
      }
    };
    requestPreview.current = request;
    const contextLost = (e: Event) => e.preventDefault();
    const element = canvas.current;
    window.addEventListener("focus", resume);
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", resume);
    element?.addEventListener("contextlost", contextLost);
    element?.addEventListener("contextrestored", resume);
    void render();
    return () => {
      stopped = true;
      if (requestPreview.current === request) requestPreview.current = () => {};
      cancelAnimationFrame(raf);
      window.removeEventListener("focus", resume);
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", resume);
      element?.removeEventListener("contextlost", contextLost);
      element?.removeEventListener("contextrestored", resume);
    };
  }, [project, playing, assetVersion]);
  useEffect(() => {
    requestPreview.current();
  }, [renderTime]);
}
