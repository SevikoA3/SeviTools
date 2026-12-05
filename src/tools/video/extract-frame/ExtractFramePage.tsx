import { useRef, useState } from "react";
import { download } from "../../../media/download";
import { Button, NumberField, SelectField } from "../../../ui/primitives";
import { FileToolLayout } from "../../FileToolLayout";
import type { ToolPageProps } from "../../ToolPageProps";
import { useFileTool } from "../../useFileTool";
import { usePreviewUrl } from "../../usePreviewUrl";
import { extractFrame, readVideoRange } from "./extract-frame";

export default function ExtractFramePage({
  title,
  onBack,
  onDirtyChange,
}: ToolPageProps) {
  const tool = useFileTool(readVideoRange, onDirtyChange);
  const [selection, setSelection] = useState<{ file: File; seconds: number }>();
  const [format, setFormat] = useState("image/png");
  const preview = usePreviewUrl(tool.source?.file);
  const video = useRef<HTMLVideoElement>(null);
  const file = tool.source?.file;
  const duration = tool.source?.data.duration ?? 0;
  const time = selection?.file === file ? (selection?.seconds ?? 0) : 0;
  function selectTime(seconds: number) {
    if (!file || !Number.isFinite(seconds)) return;
    setSelection({ file, seconds: Math.min(Math.max(0, seconds), duration) });
  }
  function save() {
    tool.process(async (source, _, signal) => {
      const blob = await extractFrame(source, time, format, signal);
      signal.throwIfAborted();
      download(
        blob,
        `frame-${time.toFixed(3)}.${format === "image/jpeg" ? "jpg" : "png"}`,
      );
    });
  }
  return (
    <FileToolLayout
      title={title}
      fileLabel="Choose video"
      accept="video/*,.mkv"
      hint="Download the video frame at or before a timestamp."
      tool={tool}
      onBack={onBack}
    >
      {preview && (
        <video
          key={preview}
          ref={video}
          className="file-tool-preview"
          src={preview}
          controls
          preload="metadata"
          aria-label="Source video preview"
        />
      )}
      <fieldset
        className="panel file-tool-settings"
        disabled={!file || tool.busy}
      >
        <legend>Frame output</legend>
        <NumberField
          label="Timestamp (s)"
          min={0}
          max={duration}
          step={0.001}
          value={time}
          onChange={(seconds) => {
            selectTime(seconds);
            if (video.current?.readyState) video.current.currentTime = seconds;
          }}
        />
        {preview && (
          <Button
            onClick={() => selectTime(video.current?.currentTime ?? time)}
          >
            Use preview time
          </Button>
        )}
        <SelectField
          label="Frame format"
          value={format}
          onChange={setFormat}
          options={[
            { value: "image/png", label: "PNG" },
            { value: "image/jpeg", label: "JPEG" },
          ]}
        />
        <div className="compression-actions">
          <Button variant="primary" onClick={save}>
            Download frame
          </Button>
        </div>
      </fieldset>
    </FileToolLayout>
  );
}
