import { useEffect, useRef, useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import type { Kind } from "../../core/project";
import { Button } from "../../ui/primitives";

export function PreviewZoom({
  kind,
  zoom: previewZoom,
  setZoom: setPreviewZoom,
  disabled,
}: {
  kind: Kind;
  zoom: number;
  setZoom: (value: number) => void;
  disabled: boolean;
}) {
  const previewZoomRef = useRef(previewZoom);
  const [previewZoomDraft, setPreviewZoomDraft] = useState("100");
  const cancelPreviewZoomCommit = useRef(false);
  const updatePreviewZoom = (next: number | ((zoom: number) => number)) => {
    const value =
      typeof next === "function" ? next(previewZoomRef.current) : next;
    previewZoomRef.current = value;
    setPreviewZoom(value);
    setPreviewZoomDraft(String(Math.round(value * 100)));
  };
  useEffect(() => {
    setPreviewZoomDraft(String(Math.round(previewZoom * 100)));
  }, [previewZoom]);
  const commitPreviewZoom = () => {
    if (cancelPreviewZoomCommit.current) {
      cancelPreviewZoomCommit.current = false;
      return;
    }
    if (!previewZoomDraft.trim()) {
      setPreviewZoomDraft(String(Math.round(previewZoomRef.current * 100)));
      return;
    }
    const value = Number(previewZoomDraft);
    if (!Number.isFinite(value)) {
      setPreviewZoomDraft(String(Math.round(previewZoomRef.current * 100)));
      return;
    }
    updatePreviewZoom(Math.min(4, Math.max(0.1, Math.round(value) / 100)));
  };
  return (
    <div className="preview-zoom" role="group" aria-label="Zoom preview">
      <Button
        variant="ghost"
        aria-label="Zoom out preview"
        title={
          kind === "audio"
            ? "Zoom out waveform; audio is unchanged"
            : "Zoom out preview; export dimensions do not change"
        }
        disabled={disabled || previewZoom <= 0.1}
        onClick={() => updatePreviewZoom((z) => Math.max(0.1, z / 1.5))}
      >
        <ZoomOut size={16} />
      </Button>
      <label className="preview-zoom-field">
        <span className="sr-only">Preview zoom (%)</span>
        <input
          type="number"
          aria-label="Preview zoom (%)"
          min={10}
          max={400}
          step={1}
          value={previewZoomDraft}
          disabled={disabled}
          onChange={(e) => setPreviewZoomDraft(e.target.value)}
          onBlur={commitPreviewZoom}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              cancelPreviewZoomCommit.current = true;
              setPreviewZoomDraft(
                String(Math.round(previewZoomRef.current * 100)),
              );
              e.currentTarget.blur();
            }
          }}
        />
        <span aria-hidden="true">%</span>
      </label>
      <Button
        variant="ghost"
        aria-label="Fit preview"
        title="Fit preview to the available area"
        disabled={disabled}
        onClick={() => {
          updatePreviewZoom(1);
        }}
      >
        Fit
      </Button>
      <Button
        variant="ghost"
        aria-label="Zoom in preview"
        title={
          kind === "audio"
            ? "Zoom in waveform; audio is unchanged"
            : "Zoom in preview; export dimensions do not change"
        }
        disabled={disabled || previewZoom >= 4}
        onClick={() => updatePreviewZoom((z) => Math.min(4, z * 1.5))}
      >
        <ZoomIn size={16} />
      </Button>
    </div>
  );
}
