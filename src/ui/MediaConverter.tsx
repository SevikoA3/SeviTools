import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Download,
  FileAudio,
  FileVideo,
  Scissors,
  Upload,
} from "lucide-react";
import { Button, SelectField } from "./primitives";
import { download } from "../media/preview";
import {
  probeMedia,
  startMediaConversion,
  type ConversionFormat,
  type MediaProbe,
} from "../media/media-converter";
import { useFileDrop } from "./useFileDrop";

type Result = { blob: Blob; name: string; format: ConversionFormat };
const fileLimit = 256 * 1048576;
export default function MediaConverter({
  onBack,
  onDirtyChange,
  onOpenEditor,
}: {
  onBack: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onOpenEditor: (kind: "video" | "audio", file: File) => void;
}) {
  const [file, setFile] = useState<File>();
  const [probe, setProbe] = useState<MediaProbe>();
  const [videoFormat, setVideoFormat] = useState("");
  const [audioFormat, setAudioFormat] = useState("");
  const [videoResult, setVideoResult] = useState<Result>();
  const [audioResult, setAudioResult] = useState<Result>();
  const [busy, setBusy] = useState(false);
  const [probing, setProbing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState(
    "Choose an MP4 video. Available formats depend on this browser's local codecs.",
  );
  const [error, setError] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const job = useRef<ReturnType<typeof startMediaConversion> | undefined>(
    undefined,
  );
  const probeJob = useRef<ReturnType<typeof probeMedia> | undefined>(undefined);
  const sourceVersion = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      job.current?.cancel();
      probeJob.current?.cancel();
    };
  }, []);
  useEffect(() => {
    onDirtyChange(busy || !!file || !!videoResult || !!audioResult);
    if (!busy && !file && !videoResult && !audioResult) return;
    const unload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [busy, file, videoResult, audioResult, onDirtyChange]);
  const setSource = async (next: File | undefined) => {
    if (!next || job.current) return;
    const request = ++sourceVersion.current;
    probeJob.current?.cancel();
    probeJob.current = undefined;
    setProbing(false);
    setFile(undefined);
    setProbe(undefined);
    setVideoResult(undefined);
    setAudioResult(undefined);
    setVideoFormat("");
    setAudioFormat("");
    setError(false);
    if (next.size > fileLimit) {
      setError(true);
      setStatus(
        "MP4 files are limited to 256 MiB. Choose a smaller local file.",
      );
      return;
    }
    setFile(next);
    setStatus("Checking local video and audio decoders…");
    setProbing(true);
    let current: ReturnType<typeof probeMedia> | undefined;
    try {
      current = probeMedia(next);
      probeJob.current = current;
      const details = await current.promise;
      if (!mounted.current || request !== sourceVersion.current) return;
      setProbe(details);
      setVideoFormat(details.videoFormats[0]?.id ?? "");
      setAudioFormat(details.audioFormats[0]?.id ?? "");
      setStatus(
        `${details.videoFormats.length} video formats and ${details.audioFormats.length} audio formats available. No media was uploaded.`,
      );
    } catch (reason) {
      if (!mounted.current || request !== sourceVersion.current) return;
      setFile(undefined);
      setError(true);
      setStatus(
        reason instanceof Error
          ? reason.message
          : "Could not read this MP4. Choose another file.",
      );
    } finally {
      if (probeJob.current === current) probeJob.current = undefined;
      if (mounted.current && request === sourceVersion.current) {
        setProbing(false);
        if (input.current) input.current.value = "";
      }
    }
  };
  const drop = useFileDrop(
    (files) =>
      void setSource(
        files.find((item) => item.type.startsWith("video/")) ?? files[0],
      ),
    busy,
  );
  const run = async (track: "video" | "audio") => {
    if (!file || !probe || job.current) return;
    const selectedId = track === "video" ? videoFormat : audioFormat;
    const format = (
      track === "video" ? probe.videoFormats : probe.audioFormats
    ).find((item) => item.id === selectedId);
    if (!format) return;
    setBusy(true);
    setProgress(0);
    setError(false);
    setStatus(
      track === "video"
        ? `Converting video to ${format.label} locally…`
        : `Extracting audio as ${format.label} locally…`,
    );
    try {
      const current = startMediaConversion(file, format, (value) => {
        if (mounted.current) setProgress(value);
      });
      job.current = current;
      const result = await current.promise;
      if (!mounted.current) return;
      const name = `${file.name.replace(/\.[^.]*$/, "") || "video"}.${format.extension}`;
      const item = { ...result, name, format };
      if (track === "video") setVideoResult(item);
      else setAudioResult(item);
      setStatus(
        `${format.label} ready · ${(result.size / 1048576).toFixed(2)} MiB · stays in browser memory until download or trim.`,
      );
    } catch (reason) {
      if (!mounted.current) return;
      setError(true);
      setStatus(
        reason instanceof Error
          ? reason.message
          : "Conversion failed. Try another available format.",
      );
    } finally {
      job.current = undefined;
      if (mounted.current) setBusy(false);
    }
  };
  const openTrim = (kind: "video" | "audio", result: Result) =>
    onOpenEditor(
      kind,
      new File([result.blob], result.name, { type: result.format.mime }),
    );
  const videoOptions = probe?.videoFormats ?? [];
  const audioOptions = probe?.audioFormats ?? [];
  return (
    <div className="editor media-converter">
      <header className="editor-title">
        <div className="title-row">
          <Button variant="ghost" aria-label="Back to tools" onClick={onBack}>
            <ArrowLeft size={18} />
          </Button>
          <div>
            <div className="eyebrow">LOCAL VIDEO TOOL</div>
            <h1>Video &amp; audio converter</h1>
          </div>
        </div>
        <Button disabled={busy} onClick={() => input.current?.click()}>
          <Upload size={16} />
          Choose MP4
        </Button>
        <input
          ref={input}
          type="file"
          accept="video/mp4,.mp4"
          disabled={busy}
          aria-label="Choose MP4 video"
          hidden
          onChange={(event) => void setSource(event.target.files?.[0])}
        />
      </header>
      <section
        className={`panel batch-drop-area file-drop-area ${drop.active ? "drag-active" : ""}`}
        aria-label="Drop MP4 video here"
        aria-busy={busy || probing}
        {...drop.handlers}
      >
        <FileVideo size={25} aria-hidden="true" />
        <p>{file ? file.name : "Drop an MP4 video here."}</p>
        <p className="small muted-text">
          MP4 input · up to 256 MiB and 180 seconds. Decoding and conversion
          stay in your browser.
        </p>
      </section>
      {probe && file && (
        <section className="converter-settings" aria-label="Conversion options">
          <fieldset className="panel converter-card" disabled={busy}>
            <h2>
              <FileVideo size={20} /> Convert video
            </h2>
            <p className="small muted-text">
              {probe.width} × {probe.height} px · {probe.duration.toFixed(2)} s
              {probe.hasAudio ? " · includes audio" : " · no audio track"}
            </p>
            <SelectField
              label="Video output format"
              value={videoFormat}
              onChange={(value) => {
                setVideoFormat(value);
                setVideoResult(undefined);
              }}
              options={videoOptions.map(({ id, label }) => ({
                value: id,
                label,
              }))}
              hint="Only available combinations for this file and browser are listed. Conversion re-encodes; inspect the result."
            />
            <div className="compression-actions">
              <Button
                variant="primary"
                disabled={busy || !videoFormat}
                onClick={() => void run("video")}
              >
                Convert video
              </Button>
              {videoResult && (
                <Button
                  disabled={busy}
                  onClick={() => download(videoResult.blob, videoResult.name)}
                >
                  <Download size={16} />
                  Download converted video
                </Button>
              )}
              {videoResult && (
                <Button
                  disabled={busy}
                  onClick={() => openTrim("video", videoResult)}
                >
                  <Scissors size={16} />
                  Trim converted video
                </Button>
              )}
            </div>
          </fieldset>
          {probe.hasAudio && (
            <fieldset className="panel converter-card" disabled={busy}>
              <h2>
                <FileAudio size={20} /> Extract audio
              </h2>
              <p className="small muted-text">
                Save the MP4's primary audio track as a separate file.
              </p>
              <SelectField
                label="Audio output format"
                value={audioFormat}
                onChange={(value) => {
                  setAudioFormat(value);
                  setAudioResult(undefined);
                }}
                options={audioOptions.map(({ id, label }) => ({
                  value: id,
                  label,
                }))}
                hint="WAV, Ogg, AAC/M4A, MP3, and FLAC appear only when this browser can encode them."
              />
              <div className="compression-actions">
                <Button
                  variant="primary"
                  disabled={busy || !audioFormat}
                  onClick={() => void run("audio")}
                >
                  Extract audio
                </Button>
                {audioResult && (
                  <Button
                    disabled={busy}
                    onClick={() => download(audioResult.blob, audioResult.name)}
                  >
                    <Download size={16} />
                    Download extracted audio
                  </Button>
                )}
                {audioResult && (
                  <Button
                    disabled={busy}
                    onClick={() => openTrim("audio", audioResult)}
                  >
                    <Scissors size={16} />
                    Trim extracted audio
                  </Button>
                )}
              </div>
            </fieldset>
          )}
        </section>
      )}
      {busy && (
        <progress
          className="converter-progress"
          value={progress}
          max={1}
          aria-label="Conversion progress"
        />
      )}
      {!file && (
        <p className="muted-text">
          No file selected. Add one to list formats your browser can actually
          encode.
        </p>
      )}
      <p className="small muted-text">
        This tool does not claim every format works in every browser. Up to 1920
        × 1080 pixels; output is 30 fps with 48 kHz stereo audio. Encoded output
        is capped at 48 MiB, not total memory. It is not saved automatically;
        download it or open it in the relevant editor before leaving this page.
      </p>
      <div className={`editor-status ${error ? "error" : ""}`} role="status">
        <span>{error ? "!" : "i"}</span>
        {status}
        {busy ? ` ${Math.round(progress * 100)}%` : ""}
      </div>
      {busy && (
        <div className="compression-actions">
          <Button variant="danger" onClick={() => job.current?.cancel()}>
            Cancel conversion
          </Button>
        </div>
      )}
    </div>
  );
}
