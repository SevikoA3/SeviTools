import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, Download, Upload } from "lucide-react";
import { Button, RangeField, SelectField } from "../../../ui/primitives";
import {
  startImageCompression,
  type ImageFormat,
} from "../../../media/image-compression";
import { download } from "../../../media/download";
import { useFileDrop } from "../../../ui/useFileDrop";

type Entry = {
  id: number;
  file: File;
  state: "Pending" | "Converting" | "Ready" | "Failed" | "Cancelled";
  blob?: Blob;
  format?: ImageFormat;
  error?: string;
};
const sourceLimit = 256 * 1048576;
const resultLimit = 128 * 1048576;

export default function BatchImageConverterPage({
  title,
  onBack,
  onDirtyChange,
}: {
  title: string;
  onBack: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [format, setFormat] = useState<ImageFormat>("image/png");
  const [quality, setQuality] = useState(0.9);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(
    "Add images, choose one output format, then convert. Each image stays separate.",
  );
  const [error, setError] = useState(false);
  const convertHint = useId();
  const hasPending = entries.some((entry) => entry.state !== "Ready");
  const input = useRef<HTMLInputElement>(null);
  const serial = useRef(0);
  const stopped = useRef(false);
  const mounted = useRef(true);
  const job = useRef<ReturnType<typeof startImageCompression> | undefined>(
    undefined,
  );
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stopped.current = true;
      job.current?.cancel();
    };
  }, []);
  useEffect(() => {
    onDirtyChange(busy || entries.length > 0);
    if (!busy && entries.length === 0) return;
    const unload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [busy, entries.length, onDirtyChange]);
  const addFiles = (files: File[]) => {
    if (busy || !files.length) return;
    if (
      entries.length + files.length > 20 ||
      entries.reduce((n, entry) => n + entry.file.size, 0) +
        files.reduce((n, file) => n + file.size, 0) >
        sourceLimit
    ) {
      setError(true);
      setStatus(
        "Queue limit: 20 files and 256 MiB of source files. Remove files before adding more.",
      );
      return;
    }
    setEntries((previous) => [
      ...previous,
      ...files.map((file): Entry => ({
        id: ++serial.current,
        file,
        state: "Pending",
      })),
    ]);
    setError(false);
    setStatus("Files added. Convert pending files when ready.");
  };
  const resetResults = () => {
    setEntries((previous) =>
      previous.map(({ id, file }) => ({ id, file, state: "Pending" })),
    );
    setError(false);
    setStatus("Settings changed. Convert pending files to create new results.");
  };
  const drop = useFileDrop(addFiles, busy);
  const convert = async () => {
    if (busy) return;
    stopped.current = false;
    setBusy(true);
    setError(false);
    let ready = entries.filter((entry) => entry.state === "Ready").length;
    let failed = 0;
    let resultBytes = entries.reduce(
      (n, entry) => n + (entry.blob?.size ?? 0),
      0,
    );
    const patch = (id: number, value: Partial<Entry>) => {
      if (mounted.current)
        setEntries((previous) =>
          previous.map((entry) =>
            entry.id === id ? { ...entry, ...value } : entry,
          ),
        );
    };
    for (const [index, entry] of entries.entries()) {
      if (stopped.current || !mounted.current) break;
      if (entry.state === "Ready") continue;
      setStatus(
        `Converting file ${index + 1} of ${entries.length}, one at a time…`,
      );
      patch(entry.id, {
        state: "Converting",
        blob: undefined,
        error: undefined,
      });
      try {
        if (!entry.file.type.startsWith("image/"))
          throw new Error("Choose a readable image file.");
        const current = startImageCompression(entry.file, { format, quality });
        job.current = current;
        const result = await current.promise;
        if (stopped.current) {
          patch(entry.id, { state: "Cancelled" });
          break;
        }
        if (resultBytes + result.blob.size > resultLimit)
          throw new Error(
            "Encoded results exceed 128 MiB. Download ready files, remove them, then retry.",
          );
        resultBytes += result.blob.size;
        ready++;
        patch(entry.id, { state: "Ready", blob: result.blob, format });
      } catch (e) {
        if (stopped.current) {
          patch(entry.id, { state: "Cancelled" });
          break;
        }
        failed++;
        patch(entry.id, {
          state: "Failed",
          error:
            e instanceof Error ? e.message : "Conversion failed. Try again.",
        });
      } finally {
        job.current = undefined;
      }
    }
    if (mounted.current) {
      setBusy(false);
      setError(failed > 0);
      setStatus(
        `${stopped.current ? "Batch cancelled" : "Batch finished"} · ${ready} ready · ${failed} failed. Ready files remain available; convert pending files to retry unfinished items.`,
      );
    }
  };
  const queueControls = (
    <section
      className={`panel batch-drop-area file-drop-area${entries.length ? " batch-queue-toolbar" : ""}${drop.active ? " drag-active" : ""}`}
      aria-label="Drop images to add to the queue"
      aria-busy={busy}
      {...drop.handlers}
    >
      <div>
        {entries.length ? (
          <>
            <h2>Image queue</h2>
            <p className="small muted-text">Drop more images here to add to the queue.</p>
          </>
        ) : (
          <p>Drop images here to start</p>
        )}
      </div>
      <Button disabled={busy} onClick={() => input.current?.click()}>
        <Upload size={16} /> Add images
      </Button>
    </section>
  );
  return (
    <div className="editor batch-image-converter">
      <header className="editor-title">
        <div className="title-row">
          <Button variant="ghost" aria-label="Back to tools" onClick={onBack}>
            <ArrowLeft size={18} />
          </Button>
          <div>
            <div className="eyebrow">LOCAL IMAGE TOOL</div>
            <h1>{title}</h1>
          </div>
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          multiple
          disabled={busy}
          onChange={(event) => {
            addFiles(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
      </header>
      {entries.length === 0 && queueControls}
      <section
        className="panel batch-settings"
        aria-label="Batch conversion settings"
      >
        <h2>Output settings</h2>
        <fieldset disabled={busy}>
          <SelectField
            label="Batch output format"
            value={format}
            options={[
              { value: "image/png", label: "PNG · lossless" },
              { value: "image/jpeg", label: "JPEG · lossy" },
              { value: "image/webp", label: "WebP · lossy" },
            ]}
            onChange={(value) => {
              setFormat(value as ImageFormat);
              resetResults();
            }}
            hint="Each actual encode checks browser support; formats are never silently substituted. JPEG fills transparency with white."
          />
          {format !== "image/png" && (
            <RangeField
              label="Batch quality"
              min={0.1}
              max={1}
              step={0.01}
              value={quality}
              onChange={(value) => {
                setQuality(value);
                resetResults();
              }}
            />
          )}
        </fieldset>
        <p className="small muted-text">
          Original dimensions are preserved. Up to 20 files, 256 MiB of sources,
          16 megapixels per image, and 8192 pixels per side. Results are held up
          to 128 MiB. Files run one at a time in a local worker. Nothing is
          uploaded or saved automatically. Download each ready file before
          leaving this page.
        </p>
        {!busy && !hasPending && (
          <p className="small muted-text" id={convertHint}>
            {entries.length ? "All files are ready to download below." : "Add images to start converting."}
          </p>
        )}
        <div className="compression-actions">
          <Button
            variant="primary"
            disabled={busy || !hasPending}
            aria-describedby={!busy && !hasPending ? convertHint : undefined}
            onClick={() => void convert()}
          >
            Convert pending files
          </Button>
          {busy && (
            <Button
              onClick={() => {
                stopped.current = true;
                job.current?.cancel();
              }}
            >
              Cancel batch
            </Button>
          )}
        </div>
      </section>
      {entries.length > 0 && queueControls}
      {entries.length > 0 && (
        <ul className="batch-results" aria-label="Conversion files">
          {entries.map((entry) => (
            <li key={entry.id} className="panel batch-result">
              <div>
                <h2>{entry.file.name}</h2>
                <p className="small">
                  {entry.state}
                  {entry.blob
                    ? ` · ${(entry.blob.size / 1024).toFixed(1)} KiB`
                    : ""}
                </p>
                {entry.error && <p className="small error">{entry.error}</p>}
              </div>
              <div className="batch-file-actions">
                {entry.blob && (
                  <Button
                    disabled={busy}
                    onClick={() =>
                      download(
                        entry.blob!,
                        `${entry.id}-${entry.file.name.replace(/\.[^.]*$/, "") || "image"}.${entry.format === "image/jpeg" ? "jpg" : entry.format!.split("/")[1]}`,
                      )
                    }
                  >
                    <Download size={16} />
                    Download
                  </Button>
                )}
                <Button
                  disabled={busy}
                  onClick={() =>
                    setEntries((previous) =>
                      previous.filter((item) => item.id !== entry.id),
                    )
                  }
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className={`editor-status ${error ? "error" : ""}`} role="status">
        <span>{error ? "!" : "i"}</span>
        {status}
      </div>
    </div>
  );
}
