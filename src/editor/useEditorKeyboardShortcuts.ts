import { useEffect } from "react";
import {
  clamp,
  duration,
  removeClip,
  type Clip,
  type Kind,
  type Project,
} from "../core/project";

type KeyboardActions = {
  pause: () => void;
  undo: () => void;
  redo: () => void;
  save: () => Promise<void>;
  openFile: () => void;
  split: (id: string, time: number) => void;
  exportImage: () => Promise<void>;
  exportMedia: () => Promise<void>;
  togglePlay: () => Promise<void>;
  seek: (time: number) => Promise<void>;
  commit: (project: Project) => void;
  update: (patch: Partial<Clip>) => void;
};

export function useEditorKeyboardShortcuts({
  kind,
  busy,
  clip,
  project,
  time,
  cancelActiveDrag,
  actions,
  setMagnet,
  setRatio,
  setTimelineTool,
}: {
  kind: Kind;
  busy: boolean;
  clip: Clip | undefined;
  project: Project;
  time: number;
  cancelActiveDrag: () => boolean;
  actions: KeyboardActions;
  setMagnet: (update: (value: boolean) => boolean) => void;
  setRatio: (update: (value: boolean) => boolean) => void;
  setTimelineTool: (tool: "select" | "razor") => void;
}) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        busy ||
        e.defaultPrevented ||
        e.isComposing ||
        target.closest(
          'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]',
        ) ||
        document.querySelector("dialog[open]")
      )
        return;
      const key = e.key.toLowerCase(),
        command = e.ctrlKey || e.metaKey;
      if (command && !e.altKey) {
        if (key === "z" || key === "y") {
          e.preventDefault();
          actions.pause();
          if (key === "y" || e.shiftKey) actions.redo();
          else actions.undo();
        } else if (key === "s") {
          e.preventDefault();
          if (!e.repeat) void actions.save();
        } else if (key === "o") {
          e.preventDefault();
          if (!e.repeat) actions.openFile();
        } else if (key === "b" && kind !== "image" && clip) {
          e.preventDefault();
          if (!e.repeat) actions.split(clip.id, time);
        } else if (key === "e" && e.shiftKey) {
          e.preventDefault();
          if (!e.repeat && project.clips.length)
            void (kind === "image"
              ? actions.exportImage()
              : actions.exportMedia());
        }
        return;
      }
      if (command || e.altKey) return;
      if (key === "escape" && cancelActiveDrag()) {
        e.preventDefault();
      } else if (key === "s" && !e.repeat) {
        e.preventDefault();
        setMagnet((value) => !value);
      } else if (key === "r" && !e.repeat && kind !== "audio") {
        e.preventDefault();
        setRatio((value) => !value);
      } else if (kind !== "image" && key === "c" && !e.repeat) {
        e.preventDefault();
        setTimelineTool("razor");
      } else if (kind !== "image" && key === "v" && !e.repeat) {
        e.preventDefault();
        setTimelineTool("select");
      } else if (
        (key === "delete" || key === "backspace") &&
        clip &&
        !e.repeat
      ) {
        e.preventDefault();
        actions.commit(removeClip(project, clip.id));
      } else if (key === "m" && clip?.kind === "audio" && !e.repeat) {
        e.preventDefault();
        actions.update({ muted: !clip.muted });
      } else if (kind !== "image" && project.clips.length) {
        if (
          key === " " &&
          (!target.closest("button, a, summary") ||
            target.closest(".timeline-clip"))
        ) {
          e.preventDefault();
          if (!e.repeat) void actions.togglePlay();
        } else if (key === "k") {
          e.preventDefault();
          actions.pause();
        } else if (key === "j" || key === "l") {
          e.preventDefault();
          void actions.seek(
            clamp(
              time + (key === "j" ? -1 : 1) * (e.shiftKey ? 5 : 1),
              0,
              duration(project),
            ),
          );
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });
}
