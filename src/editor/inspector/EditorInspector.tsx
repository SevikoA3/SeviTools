import { useEffect, useRef, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import type { Clip, Kind } from "../../core/project";
import { SegmentedControl } from "../../ui/primitives";

export function EditorInspector({
  kind,
  clip,
  previewHeight,
  panel,
  setPanel,
  busy,
  actions,
  edit,
  output,
  frame,
}: {
  kind: Kind;
  clip?: Clip;
  previewHeight?: number;
  panel: string;
  setPanel: (panel: string) => void;
  busy: boolean;
  actions?: ReactNode;
  edit: ReactNode;
  output: ReactNode;
  frame?: ReactNode;
}) {
  const inspectorScroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    inspectorScroll.current?.scrollTo(0, 0);
  }, [panel, clip?.id]);
  return (
    <aside
      className="inspector panel"
      style={{ height: previewHeight }}
      aria-label="Inspector"
    >
      <header className="panel-head">
        <span>
          <SlidersHorizontal size={16} />
          {kind === "audio" ? "Audio controls" : "Inspector"}
        </span>
        <span className="mono">{clip?.kind.toUpperCase() ?? "—"}</span>
      </header>
      <SegmentedControl
        label="Settings panel"
        items={[
          { value: "transform", label: "Edit" },
          { value: "export", label: "Export" },
        ]}
        value={panel}
        onChange={setPanel}
      />
      <div
        className="inspector-scroll"
        ref={inspectorScroll}
        role="region"
        aria-label="Inspector settings"
        tabIndex={0}
      >
        {panel === "transform" && actions}
        <fieldset className="inspector-content" disabled={busy}>
          {panel === "transform" ? edit : output}
          {frame}
        </fieldset>
      </div>
    </aside>
  );
}
