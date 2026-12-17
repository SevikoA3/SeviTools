import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { ArrowDown, ArrowUp, Check, GripVertical, Play } from "lucide-react";
import { Button } from "../ui/primitives";
import "./merge-file-list.css";

export function moveMergeFile<T>(items: T[], from: number, to: number) {
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function MergeFileList({
  files,
  selectedIndex,
  disabled,
  onSelect,
  onMove,
  onReplace,
  renderDetails,
}: {
  files: { id: string | number; name: string; duration?: number }[];
  selectedIndex: number;
  disabled: boolean;
  onSelect: (index: number) => void;
  onMove: (from: number, to: number) => void;
  onReplace: () => void;
  renderDetails?: (index: number) => ReactNode;
}) {
  const list = useRef<HTMLOListElement>(null);
  const drag = useRef<{ pointer: number; from: number; x: number; y: number }>(null);
  const frame = useRef(0);
  const [drop, setDrop] = useState<{ index: number; edge: "before" | "after" }>();
  const [status, setStatus] = useState("");

  function targetIndex(x: number, y: number) {
    const element = list.current;
    if (!element) return -1;
    const bounds = element.getBoundingClientRect();
    if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom)
      return -1;
    return Array.from(element.children).findIndex(
      (row) => y <= row.getBoundingClientRect().bottom,
    );
  }

  function trackDrag() {
    const current = drag.current;
    if (!current) return;
    const { x, y, from } = current;
    const edgeSize = 56;
    if (y < edgeSize || y > window.innerHeight - edgeSize)
      window.scrollBy(0, y < edgeSize ? -12 : 12);
    const index = targetIndex(x, y);
    const edge = index < from ? "before" : "after";
    setDrop((last) => {
      if (index < 0 || index === from) return undefined;
      return last?.index === index && last.edge === edge ? last : { index, edge };
    });
    frame.current = requestAnimationFrame(trackDrag);
  }

  function cancelDrag() {
    drag.current = null;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    setDrop(undefined);
  }

  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  useEffect(() => {
    if (disabled) cancelDrag();
  }, [disabled]);

  function move(from: number, to: number) {
    if (disabled || to === from || to < 0 || to >= files.length) return false;
    onMove(from, to);
    setStatus(`Moved ${files[from].name} to position ${to + 1} of ${files.length}.`);
    return true;
  }

  function moveWithButton(
    event: MouseEvent<HTMLButtonElement>,
    from: number,
    to: number,
  ) {
    const button = event.currentTarget;
    if (!move(from, to)) return;
    // A button move invalidates the row index captured by an active drag.
    cancelDrag();
    requestAnimationFrame(() => button.focus());
  }

  function beginDrag(event: PointerEvent, from: number) {
    if (disabled || event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, from, x: event.clientX, y: event.clientY };
  }

  function updateDrag(event: PointerEvent) {
    if (drag.current?.pointer !== event.pointerId) return;
    drag.current.x = event.clientX;
    drag.current.y = event.clientY;
    if (!frame.current) frame.current = requestAnimationFrame(trackDrag);
  }

  function cancelPointerDrag(event: PointerEvent) {
    if (drag.current?.pointer === event.pointerId) cancelDrag();
  }

  function finishDrag(event: PointerEvent) {
    if (drag.current?.pointer !== event.pointerId) return;
    const from = drag.current.from;
    const to = targetIndex(event.clientX, event.clientY);
    cancelDrag();
    move(from, to);
  }

  return (
    <>
      <div className="merge-file-actions">
        <p className="small muted-text merge-file-hint">
          Select a file to preview. Drag the handle or use the arrows to reorder.
        </p>
        <Button disabled={disabled} onClick={onReplace}>Replace files</Button>
      </div>
      <ol className="merge-file-list" ref={list}>
        {files.map((file, index) => (
          <li key={file.id} data-drop-edge={drop?.index === index ? drop.edge : undefined}>
            <div className="merge-file-row">
              <span
                className="merge-file-handle"
                aria-hidden="true"
                data-disabled={disabled || undefined}
                onPointerDown={(event) => beginDrag(event, index)}
                onPointerMove={updateDrag}
                onPointerUp={finishDrag}
                onPointerCancel={cancelPointerDrag}
                onLostPointerCapture={cancelPointerDrag}
              >
                <GripVertical size={16} />
              </span>
              <Button
                className="merge-file-preview"
                aria-label={`Preview ${file.name}`}
                aria-pressed={selectedIndex === index}
                disabled={disabled}
                onClick={() => onSelect(index)}
              >
                {selectedIndex === index ? <Check size={16} /> : <Play size={16} />}
                <span>
                  {file.name}
                  {file.duration !== undefined && (
                    <small className="mono">{file.duration.toFixed(2)} s</small>
                  )}
                </span>
              </Button>
              <Button
                className="icon-button"
                variant="ghost"
                aria-label={`Move ${file.name} up`}
                aria-disabled={index === 0 || undefined}
                disabled={disabled}
                onClick={(event) => moveWithButton(event, index, index - 1)}
              >
                <ArrowUp size={16} />
              </Button>
              <Button
                className="icon-button"
                variant="ghost"
                aria-label={`Move ${file.name} down`}
                aria-disabled={index === files.length - 1 || undefined}
                disabled={disabled}
                onClick={(event) => moveWithButton(event, index, index + 1)}
              >
                <ArrowDown size={16} />
              </Button>
            </div>
            {renderDetails?.(index)}
          </li>
        ))}
      </ol>
      <span className="sr-only" role="status">{status}</span>
    </>
  );
}
