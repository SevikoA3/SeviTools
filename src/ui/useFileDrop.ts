import { useRef, useState, type DragEvent } from "react";

/** File-only drop feedback; nested elements must not flicker the active state. */
export function useFileDrop(
  onFiles: (files: File[]) => void,
  disabled: boolean,
) {
  const [active, setActive] = useState(false);
  const depth = useRef(0);
  const isFile = (event: DragEvent) =>
    Array.from(event.dataTransfer.types).includes("Files");
  return {
    active: active && !disabled,
    handlers: {
      onDragEnter(event: DragEvent) {
        if (!isFile(event)) return;
        event.preventDefault();
        depth.current++;
        if (!disabled) setActive(true);
      },
      onDragOver(event: DragEvent) {
        if (!isFile(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = disabled ? "none" : "copy";
      },
      onDragLeave(event: DragEvent) {
        if (!isFile(event)) return;
        depth.current = Math.max(0, depth.current - 1);
        if (!depth.current) setActive(false);
      },
      onDrop(event: DragEvent) {
        if (!isFile(event)) return;
        event.preventDefault();
        depth.current = 0;
        setActive(false);
        if (!disabled) onFiles(Array.from(event.dataTransfer.files));
      },
    },
  };
}
