import {
  ArrowLeft,
  Download,
  FileAudio,
  FileVideo,
  Scissors,
  Upload,
} from "lucide-react";
import { useEffect, useId, useState } from "react";
import { download } from "../../../media/download";
import { Button, NumberField, SelectField } from "../../../ui/primitives";
import type { ToolPageProps } from "../../ToolPageProps";
import { usePreviewUrl } from "../../usePreviewUrl";
import { useMp4Conversion } from "./useMp4Conversion";
import "../../file-tool.css";

export default function Mp4ToolPage({
  track,
  title,
  onBack,
  onDirtyChange,
  onOpenTool,
  initialFile,
  onInitialFileConsumed,
  trimOnly = false,
}: ToolPageProps & { track: "video" | "audio"; trimOnly?: boolean }) {
  const conversion = useMp4Conversion(track, onDirtyChange);
  const unavailableHint = useId();
  const [range, setRange] = useState<{
    file: File;
    start: number;
    end: number;
  }>();
  const {
    input,
    drop,
    file,
    probe,
    result,
    busy,
    probing,
    progress,
    status,
    error,
    options,
    formatId,
  } = conversion;
  useEffect(() => {
    if (!initialFile) return;
    void conversion.setSource(initialFile).finally(onInitialFileConsumed);
  }, [initialFile]);
  const preview = usePreviewUrl(trimOnly && probe ? file : undefined);
  const bounds =
    range && range.file === file
      ? range
      : { start: 0, end: probe?.duration ?? 0 };
  function updateRange(start: number, end: number) {
    if (!file) return;
    setRange({ file, start, end });
    conversion.clearResult();
  }
  const video = track === "video";
  const action = trimOnly
    ? "Trim video"
    : video
      ? "Convert video"
      : "Extract audio";
  const output = trimOnly
    ? "trimmed video"
    : video
      ? "converted video"
      : "extracted audio";
  const unavailableFormat = Boolean(probe && !options.length);
  const blockingMessage = unavailableFormat
    ? status
    : probe && trimOnly && bounds.end <= bounds.start
      ? "End time must be later than the start time."
      : undefined;
  const Icon = video ? FileVideo : FileAudio;
  return (
    <div className="editor file-tool media-converter">
      <header className="editor-title">
        <div className="title-row">
          <Button variant="ghost" aria-label="Back to tools" onClick={onBack}>
            <ArrowLeft size={18} />
          </Button>
          <h1>{title}</h1>
        </div>
        {!probe && (
          <Button disabled={busy} onClick={() => input.current?.click()}>
            <Upload size={16} /> {trimOnly ? "Choose video" : "Choose MP4"}
          </Button>
        )}
        <input
          ref={input}
          type="file"
          accept={trimOnly ? "video/*,.mkv" : "video/mp4,.mp4"}
          disabled={busy}
          aria-label={trimOnly ? "Choose local video" : "Choose MP4 video"}
          hidden
          onChange={(event) =>
            void conversion.setSource(event.target.files?.[0])
          }
        />
      </header>
      <div
        className={`file-tool-workspace ${probe && drop.active ? "drag-active" : ""}`}
        data-drop-label="Drop to replace the video"
        {...(probe ? drop.handlers : {})}
      >
        {!probe && (
          <section
            className={`panel batch-drop-area file-drop-area ${drop.active ? "drag-active" : ""}`}
            aria-label="Drop MP4 video here"
            aria-busy={busy || probing}
            {...drop.handlers}
          >
            <Icon size={25} aria-hidden="true" />
            <p>
              {file?.name ??
                (trimOnly ? "Drop a video here." : "Drop an MP4 video here.")}
            </p>
            <p className="small muted-text">
              {trimOnly ? "Supported local video" : "MP4 input"} up to 256 MiB,
              180 seconds, and 1920 × 1080 pixels.
            </p>
          </section>
        )}
        {probe && (
          <fieldset className="panel file-tool-settings" disabled={busy}>
            <legend>{video ? "Video output" : "Audio output"}</legend>
            <div className="converter-source">
              <strong>{file?.name}</strong>
              <Button onClick={() => input.current?.click()}>Replace video</Button>
            </div>
            {trimOnly && preview && (
              <>
                <video
                  className="file-tool-preview"
                  src={preview}
                  controls
                  preload="metadata"
                  aria-label="Video preview"
                />
                <div className="field-grid">
                  <NumberField
                    label="Start time (s)"
                    min={0}
                    max={bounds.end}
                    step={0.001}
                    value={bounds.start}
                    onChange={(start) => updateRange(start, bounds.end)}
                  />
                  <NumberField
                    label="End time (s)"
                    min={bounds.start}
                    max={probe.duration}
                    step={0.001}
                    value={bounds.end}
                    onChange={(end) => updateRange(bounds.start, end)}
                  />
                </div>
              </>
            )}
            <p className="small muted-text">
              {probe.duration.toFixed(2)} s
              {video &&
                ` · ${probe.width} × ${probe.height} px · ${probe.hasAudio ? "includes audio" : "no audio track"}`}
            </p>
            {!unavailableFormat && (
              <SelectField
                label={video ? "Video output format" : "Audio output format"}
                value={formatId}
                onChange={conversion.selectFormat}
                options={options.map(({ id, label }) => ({ value: id, label }))}
                hint="Formats are checked against this file and your browser."
              />
            )}
            {blockingMessage && (
              <p
                id={unavailableHint}
                className="small muted-text"
                role={unavailableFormat ? "status" : undefined}
              >
                {blockingMessage}
              </p>
            )}
            <div className="compression-actions">
              <Button
                variant="primary"
                disabled={Boolean(blockingMessage)}
                aria-describedby={blockingMessage ? unavailableHint : undefined}
                onClick={() =>
                  void conversion.run(
                    trimOnly
                      ? { start: bounds.start, end: bounds.end }
                      : undefined,
                  )
                }
              >
                {action}
              </Button>
              {result && (
                <>
                  <Button onClick={() => download(result.blob, result.name)}>
                    <Download size={16} /> Download {output}
                  </Button>
                  {!trimOnly && (
                    <Button
                      onClick={() =>
                        onOpenTool(
                          video ? "trim-video" : "trim-audio",
                          new File([result.blob], result.name, {
                            type: result.format.mime,
                          }),
                        )
                      }
                    >
                      <Scissors size={16} /> Trim {output}
                    </Button>
                  )}
                </>
              )}
            </div>
          </fieldset>
        )}
        {busy && (
          <progress
            className="converter-progress"
            value={progress}
            max={1}
            aria-label="Conversion progress"
          />
        )}
        {!unavailableFormat && (
          <p className="small muted-text">
            {video
              ? "Video is re-encoded at 30 fps. "
              : "Extracts the primary audio track. "}
            Audio output is 48 kHz stereo. Encoded output is capped at 48 MiB.
          </p>
        )}
        {!blockingMessage && (
          <div className={`editor-status ${error ? "error" : ""}`} role="status">
            <span aria-hidden="true">{error ? "!" : "i"}</span>
            {status}
            {busy ? ` ${Math.round(progress * 100)}%` : ""}
          </div>
        )}
        {busy && (
          <div className="compression-actions">
            <Button variant="danger" onClick={conversion.cancel}>
              Cancel conversion
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
