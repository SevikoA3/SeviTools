import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "../ui/primitives";
import type { useFileTool } from "./useFileTool";
import "./file-tool.css";

type FileControls = Pick<
  ReturnType<typeof useFileTool>,
  "input" | "drop" | "choose" | "busy" | "error" | "source"
>;

export function FileToolLayout({
  title,
  accept,
  hint,
  tool,
  onBack,
  children,
  fileLabel = "Choose local file",
}: {
  title: string;
  accept: string;
  hint: string;
  fileLabel?: string;
  tool: FileControls;
  onBack: () => void;
  children?: ReactNode;
}) {
  return (
    <section className="editor file-tool">
      <header className="editor-title">
        <div className="title-row">
          <Button variant="ghost" aria-label="Back to tools" onClick={onBack}>
            <ArrowLeft size={18} />
          </Button>
          <h1>{title}</h1>
        </div>
        <Button
          onClick={() => tool.input.current?.click()}
          disabled={tool.busy}
        >
          Choose file
        </Button>
        <input
          ref={tool.input}
          type="file"
          aria-label={fileLabel}
          accept={accept}
          hidden
          onChange={(event) => {
            tool.choose(event.currentTarget.files?.[0]);
            event.currentTarget.value = "";
          }}
        />
      </header>
      <section
        aria-label="Drop a file here"
        className={`panel batch-drop-area file-drop-area ${tool.drop.active ? "drag-active" : ""}`}
        {...tool.drop.handlers}
      >
        <p>{tool.source?.file.name ?? "Drop a file here"}</p>
        <p className="small muted-text">{hint}</p>
      </section>
      {children}
      <div
        className={`editor-status ${tool.error ? "error" : ""}`}
        role="status"
      >
        {tool.error || (tool.busy ? "Processing locally…" : "")}
      </div>
    </section>
  );
}
