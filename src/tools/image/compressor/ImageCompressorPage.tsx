import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Download, Upload } from "lucide-react";
import { Button, RangeField, SelectField } from "../../../ui/primitives";
import { download } from "../../../media/download";
import { useFileDrop } from "../../../ui/useFileDrop";
import { LIMITS } from "../../../media/limits";
import {
  startImageCompression,
  type CompressionResult,
  type ImageFormat,
} from "../../../media/image-compression";

type Source = { file: File; width: number; height: number; url: string };
const formatChoices = [
  { value: "image/png", label: "PNG · lossless" },
  { value: "image/jpeg", label: "JPEG · lossy" },
  { value: "image/webp", label: "WebP · lossy" },
];
export default function ImageCompressorPage({
  title,
  onBack,
  onDirtyChange,
}: {
  title: string;
  onBack: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [source, setSource] = useState<Source>();
  const [format, setFormat] = useState<ImageFormat>("image/png");
  const [mode, setMode] = useState("quality");
  const [quality, setQuality] = useState(0.8);
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [target, setTarget] = useState("100");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(
    "Open an image to measure its compressed size. Files never leave this device.",
  );
  const [error, setError] = useState(false);
  const [result, setResult] = useState<{
    key: string;
    value: CompressionResult;
  }>();
  const fileInput = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const job = useRef<ReturnType<typeof startImageCompression> | undefined>(
    undefined,
  );
  const configKey = JSON.stringify([
    source?.url,
    width,
    height,
    format,
    mode,
    quality,
    target,
  ]);
  const prepared = result?.key === configKey ? result.value : undefined;
  const stale = !!result && !prepared;
  useEffect(
    () => () => {
      if (source) URL.revokeObjectURL(source.url);
    },
    [source],
  );
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      job.current?.cancel();
    };
  }, []);
  const dirty = busy || !!source;
  useEffect(() => {
    onDirtyChange(dirty);
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [dirty, onDirtyChange]);
  const load = async (file?: File) => {
    if (!file || busy) return;
    setBusy(true);
    setError(false);
    setStatus("Opening image locally…");
    let image: ImageBitmap | undefined;
    try {
      if (!file.type.startsWith("image/"))
        throw new Error("Choose a local image file.");
      if (file.size > LIMITS.fileBytes)
        throw new Error("The local file limit is 256 MiB.");
      image = await createImageBitmap(file);
      if (!mounted.current) return;
      if (image.width * image.height > LIMITS.imagePixels)
        throw new Error("Image exceeds the 16-megapixel limit.");
      setSource({
        file,
        width: image.width,
        height: image.height,
        url: URL.createObjectURL(file),
      });
      setWidth(String(image.width));
      setHeight(String(image.height));
      setResult(undefined);
      const known = formatChoices.some((choice) => choice.value === file.type);
      setFormat(known ? (file.type as ImageFormat) : "image/png");
      setStatus(
        known
          ? "Image ready. Choose quality or a target size, then estimate."
          : "Image ready. PNG is selected for this source; choose the output format explicitly.",
      );
    } catch (e) {
      if (!mounted.current) return;
      setError(true);
      setStatus(
        e instanceof Error && /limit/.test(e.message)
          ? e.message
          : "The image could not be opened. Choose a readable image file; your previous image is unchanged.",
      );
    } finally {
      image?.close();
      if (mounted.current) setBusy(false);
    }
  };
  const drop = useFileDrop((files) => {
    if (files.length !== 1) {
      setError(true);
      setStatus(
        "Drop one image at a time here. Use Batch Image Converter for multiple images. Your current image is unchanged.",
      );
      return;
    }
    void load(files[0]);
  }, busy);
  const resize = (axis: "width" | "height", value: string) => {
    if (axis === "width") setWidth(value);
    else setHeight(value);
    const n = Number(value);
    if (source && value && Number.isInteger(n) && n > 0) {
      if (axis === "width")
        setHeight(
          String(Math.max(1, Math.round((n * source.height) / source.width))),
        );
      else
        setWidth(
          String(Math.max(1, Math.round((n * source.width) / source.height))),
        );
    }
  };
  const estimate = async () => {
    if (!source) return;
    setBusy(true);
    setError(false);
    setResult(undefined);
    setStatus("Encoding locally to measure the actual size…");
    try {
      const current = startImageCompression(source.file, {
        width: Number(width),
        height: Number(height),
        format,
        quality,
        targetBytes: mode === "target" ? Number(target) * 1024 : undefined,
      });
      job.current = current;
      const value = await current.promise;
      if (!mounted.current) return;
      setResult({ key: configKey, value });
      setStatus(
        value.targetMet === undefined
          ? "Size measured. Download uses these exact encoded bytes."
          : value.targetMet
            ? "Target met. Dimensions and format were not changed to meet it."
            : `Target not met at these dimensions. ${format === "image/png" ? "PNG ignores quality settings." : "The 10% quality result is still too large."} Reduce dimensions or explicitly choose another format or a larger target.`,
      );
    } catch (e) {
      if (!mounted.current) return;
      setError(!(e instanceof DOMException && e.name === "AbortError"));
      setStatus(
        e instanceof Error ? e.message : "Compression failed. Try again.",
      );
    } finally {
      job.current = undefined;
      if (mounted.current) setBusy(false);
    }
  };
  const valid =
    !!source &&
    [Number(width), Number(height)].every(
      (n) => Number.isInteger(n) && n >= 1 && n <= 8192,
    ) &&
    Number(width) * Number(height) <= LIMITS.imagePixels &&
    (mode !== "target" ||
      (target.trim() !== "" &&
        Number.isFinite(Number(target)) &&
        Number(target) > 0));
  return (
    <div className="editor image-compressor">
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
        <Button onClick={() => fileInput.current?.click()} disabled={busy}>
          <Upload size={16} />
          {source ? "Replace image" : "Open image"}
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          hidden
          disabled={busy}
          onChange={(event) => {
            void load(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </header>
      <div className="compression-layout">
        <section
          className={`panel compression-source file-drop-area ${drop.active ? "drag-active" : ""}`}
          aria-label="Source image"
          aria-busy={busy}
          {...drop.handlers}
        >
          <header className="panel-head">
            Source image <small>Original file is unchanged</small>
          </header>
          <div className="compression-preview">
            {source ? (
              <img src={source.url} alt="Source preview" draggable={false} />
            ) : (
              <p className="muted-text">
                Drop one image here or choose Open image.
              </p>
            )}
          </div>
          {source && (
            <p className="compression-source-info small muted-text">
              Drop one image here to replace the source, or use Replace image.
            </p>
          )}
          {source && (
            <p className="compression-source-info small">
              {source.width} × {source.height} px ·{" "}
              {(source.file.size / 1024).toFixed(1)} KiB
            </p>
          )}
        </section>
        <section
          className="panel compression-settings"
          aria-label="Image compression settings"
        >
          <h2>Compression settings</h2>
          <fieldset disabled={busy || !source}>
            <SelectField
              label="Compression format"
              value={format}
              options={formatChoices}
              onChange={(v) => setFormat(v as ImageFormat)}
              hint="The actual encode checks browser support. No silent format substitution. JPEG fills transparency with white."
            />
            <SelectField
              label="Compression mode"
              value={mode}
              options={[
                { value: "quality", label: "Quality" },
                { value: "target", label: "Target size" },
              ]}
              onChange={setMode}
            />
            {mode === "target" ? (
              <div className="field">
                <label htmlFor="compression-target">Target size (KiB)</label>
                <input
                  id="compression-target"
                  aria-describedby="compression-target-hint"
                  type="number"
                  min="0.001"
                  step="any"
                  value={target}
                  onChange={(event) => setTarget(event.target.value)}
                />
                <small id="compression-target-hint">
                  1 KiB = 1024 bytes. JPEG/WebP searches quality from 10–100%;
                  PNG has fixed lossless quality. A target is not guaranteed.
                </small>
              </div>
            ) : (
              format !== "image/png" && (
                <RangeField
                  label="Compression quality"
                  min={0.1}
                  max={1}
                  step={0.01}
                  value={quality}
                  onChange={setQuality}
                />
              )
            )}
            <div className="field-grid">
              <label className="field">
                Compression width (px)
                <input
                  type="number"
                  min="1"
                  max="8192"
                  step="1"
                  value={width}
                  onChange={(event) => resize("width", event.target.value)}
                />
              </label>
              <label className="field">
                Compression height (px)
                <input
                  type="number"
                  min="1"
                  max="8192"
                  step="1"
                  value={height}
                  onChange={(event) => resize("height", event.target.value)}
                />
              </label>
            </div>
            <p className="small muted-text">
              Aspect ratio is preserved. Up to 16 megapixels, 8192 pixels per
              side. Target size never changes dimensions automatically.
              JPEG/WebP are lossy, even at 100%; the result can be larger than
              the source.
            </p>
          </fieldset>
          {!valid && source && !busy && (
            <p className="small error">
              Enter valid dimensions within the limits and a positive target
              size.
            </p>
          )}
          <div className="compression-actions">
            <Button
              variant="primary"
              disabled={busy || !valid}
              onClick={() => void estimate()}
            >
              Estimate size
            </Button>
            {busy && job.current && (
              <Button onClick={() => job.current?.cancel()}>
                Cancel compression
              </Button>
            )}
          </div>
          {prepared && (
            <div className="compression-result">
              <h3>Encoded result</h3>
              <p>
                <strong>{(prepared.blob.size / 1024).toFixed(1)} KiB</strong> ·{" "}
                <output aria-label="Encoded size in bytes">
                  {prepared.blob.size}
                </output>{" "}
                bytes
              </p>
              <p className="small">
                {((prepared.blob.size / source!.file.size) * 100).toFixed(1)}%
                of source size
                {format !== "image/png"
                  ? ` · quality ${Math.round(prepared.quality * 100)}%`
                  : " · lossless PNG"}
              </p>
            </div>
          )}
          <Button
            disabled={!prepared || busy}
            onClick={() =>
              prepared &&
              download(
                prepared.blob,
                `sevitools-compressed.${format === "image/jpeg" ? "jpg" : format.split("/")[1]}`,
              )
            }
          >
            <Download size={16} />
            Download compressed image
          </Button>
        </section>
      </div>
      <div className={`editor-status ${error ? "error" : ""}`} role="status">
        <span>{error ? "!" : "i"}</span>
        {stale && !error && !busy
          ? "Settings changed. Estimate again before downloading."
          : status}
      </div>
    </div>
  );
}
