import { ArrowLeft, Download, Redo2, Save, Undo2 } from "lucide-react";
import type { Kind } from "../core/project";
import { Button, IconButtonGroup } from "../ui/primitives";

export function EditorHeader({
  kind,
  title,
  onBack,
  busy,
  canUndo,
  canRedo,
  undo,
  redo,
  canSave,
  save,
  canExport,
  exportFile,
}: {
  kind: Kind;
  title: string;
  onBack: () => void;
  busy: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  canSave: boolean;
  save: () => Promise<void>;
  canExport: boolean;
  exportFile: () => Promise<void>;
}) {
  return (
    <header className="editor-title">
      <div className="title-row">
        <Button variant="ghost" aria-label="Back to tools" onClick={onBack}>
          <ArrowLeft size={18} />
        </Button>
        <div>
          <div className="eyebrow">LOCAL WORKSPACE / {kind.toUpperCase()}</div>
          <h1>{title}</h1>
        </div>
      </div>
      <div className="editor-actions">
        <IconButtonGroup label="History">
          <Button
            variant="ghost"
            aria-label="Undo"
            disabled={!canUndo || busy}
            onClick={undo}
          >
            <Undo2 size={18} />
          </Button>
          <Button
            variant="ghost"
            aria-label="Redo"
            disabled={!canRedo || busy}
            onClick={redo}
          >
            <Redo2 size={18} />
          </Button>
        </IconButtonGroup>
        <Button
          aria-label="Save project"
          disabled={busy || !canSave}
          onClick={() => void save()}
        >
          <Save size={17} />
          <span>Save</span>
        </Button>
        <Button
          variant="primary"
          aria-label="Export file"
          disabled={busy || !canExport}
          onClick={() => void exportFile()}
        >
          <Download size={17} />
          Export file
        </Button>
      </div>
    </header>
  );
}
