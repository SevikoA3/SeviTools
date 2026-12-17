import { useEffect, useState } from "react";
import { Button, SelectField } from "../../ui/primitives";
import { download } from "../../media/download";
import { canShareFile, shareFile } from "../../media/share-file";
import {
  inspectVideo,
  runVideoTool,
  type VideoInfo,
  type VideoToolMode,
  type VideoToolOptions,
  type VideoToolPageMode,
  type VideoToolResult,
} from "../../media/video-tools";
import { FileToolLayout } from "../FileToolLayout";
import { MergeFileList, moveMergeFile } from "../MergeFileList";
import { useFileTool } from "../useFileTool";
import { usePreviewUrl } from "../usePreviewUrl";
import type { ToolPageProps } from "../ToolPageProps";
import { VideoToolSettings } from "./VideoToolSettings";
import "./video-tool-page.css";

type VideoSource = { files: File[]; info: VideoInfo[] };

const hints: Record<VideoToolPageMode, string> = {
  compress:
    "Reduce the file size with a locally encoded MP4 or WebM. Outputs are capped at 48 MiB and 1080p.",
  resize:
    "Set a maximum output box in pixels. The original aspect ratio is preserved.",
  crop: "Enter a crop rectangle in source-video pixels or choose a common aspect ratio.",
  rotate: "Rotate clockwise by 90°, 180°, or 270° and export a new video.",
  flip: "Flip the picture horizontally or vertically and export a new video.",
  split:
    "Create numbered video parts from a local video. Up to 12 outputs are allowed.",
  merge:
    "Join two or more local videos in the selected order. Total duration is limited to 180 seconds.",
  gif: "Create a small animated GIF from the beginning of a video, up to five seconds at 360 pixels wide.",
  inspect:
    "Read video properties and descriptive metadata locally in this browser.",
  "remove-metadata":
    "Re-encode the video without descriptive metadata. The source file is left untouched.",
  speed:
    "Change playback speed between 0.5× and 2×. Audio pitch changes with the selected speed.",
};

function metadataDetails(info: VideoInfo) {
  return [
    ["Container", info.type || "Unknown"],
    ["Duration", info.duration.toFixed(2) + " seconds"],
    ["Dimensions", info.width + " × " + info.height],
    ["Video codec", info.videoCodec],
    ["Audio codec", info.audioCodec],
    ["Tracks", String(info.tracks)],
  ];
}

export default function VideoToolPage({
  mode,
  title,
  onBack,
  onDirtyChange,
}: ToolPageProps & { mode: VideoToolPageMode }) {
  const multiple = mode === "merge";
  const tool = useFileTool<VideoSource, VideoToolResult>(
    async (file, signal, additionalFiles) => {
      const files = [file, ...additionalFiles];
      if (files.length > 12)
        throw new Error("Choose no more than 12 videos at a time.");
      if (
        files.reduce((total, item) => total + item.size, 0) >
        256 * 1024 * 1024
      )
        throw new Error("The selected videos must total 256 MiB or less.");
      if (multiple && files.length < 2)
        throw new Error("Choose at least two videos to merge.");
      const info: VideoInfo[] = [];
      for (const item of files) info.push(await inspectVideo(item, signal));
      return { files, info };
    },
    onDirtyChange,
    { multiple },
  );
  const [options, setOptions] = useState<VideoToolOptions>({});
  const [cropAspect, setCropAspect] = useState("free");
  const [shareError, setShareError] = useState("");
  const [merge, setMerge] = useState<{
    source: VideoSource;
    order: number[];
    preview: number;
  }>();
  const [partIndex, setPartIndex] = useState(0);
  const source = tool.source;
  const info = source?.data.info[0];
  const result = tool.result;
  const currentMerge = merge?.source === source?.data ? merge : undefined;
  const order = currentMerge?.order ?? source?.data.files.map((_, index) => index) ?? [];
  const preview = currentMerge?.preview ?? 0;
  const sourcePreview = usePreviewUrl(source?.data.files[preview]);
  const resultBlob = result?.outputs[partIndex]?.blob;
  const resultPreview = usePreviewUrl(resultBlob);

  useEffect(() => {
    const sourceInfo = source?.data.info[0];
    setOptions(
      mode === "resize" && sourceInfo
        ? {
            width: Math.min(sourceInfo.width, 1920),
            height: Math.min(sourceInfo.height, 1080),
          }
        : mode === "compress" && sourceInfo
          ? { targetMiB: 10 }
          : {},
    );
    setCropAspect("free");
    setShareError("");
    setMerge(undefined);
  }, [source, mode]);

  function update(patch: Partial<VideoToolOptions>) {
    setOptions((current) => ({ ...current, ...patch }));
    tool.clearResult();
  }

  function process() {
    setPartIndex(0);
    tool.process((_, data, signal) => {
      if (mode === "inspect") throw new Error("Choose a processing tool.");
      const selectedOptions =
        mode === "flip"
          ? { ...options, flipHorizontal: options.flipHorizontal ?? true }
          : mode === "compress"
            ? { ...options, targetMiB: options.targetMiB ?? 10 }
            : options;
      return runVideoTool(
        multiple ? order.map((index) => data.files[index]) : data.files,
        mode as VideoToolMode,
        selectedOptions,
        signal,
      );
    });
  }

  async function share(output: VideoToolResult["outputs"][number]) {
    setShareError("");
    try {
      await shareFile(output.blob, output.name);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setShareError(
          error instanceof Error ? error.message : "Could not share this file.",
        );
    }
  }

  return (
    <FileToolLayout
      title={title}
      accept="video/*,.mkv,.mov"
      hint={hints[mode]}
      fileLabel={multiple ? "Choose local video files" : "Choose local video"}
      multiple={multiple}
      replaceInContent={multiple}
      tool={tool}
      onBack={onBack}
    >
      {source &&
        info &&
        (mode === "inspect" ? (
          <section
            className="panel video-tool-metadata"
            aria-label="Video details"
          >
            <h2>Video details</h2>
            <dl>
              {metadataDetails(info).map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <h2>Descriptive metadata</h2>
            {info.tags.length ? (
              <dl>
                {info.tags.map((tag) => (
                  <div key={tag.name}>
                    <dt>{tag.name}</dt>
                    <dd>{tag.value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="muted-text">No descriptive metadata was found.</p>
            )}
          </section>
        ) : (
          <>
            {sourcePreview && (
              <video
                key={sourcePreview}
                className="file-tool-preview"
                src={sourcePreview}
                controls
                preload="metadata"
                aria-label="Source video preview"
              />
            )}
            {multiple && (
              <section
                className="panel video-tool-file-list"
                aria-label="Videos to merge"
              >
                <h2>Merge order</h2>
                <MergeFileList
                  files={order.map((index) => ({
                    id: index,
                    name: source.data.files[index].name,
                    duration: source.data.info[index].duration,
                  }))}
                  selectedIndex={order.indexOf(preview)}
                  disabled={tool.busy}
                  onReplace={() => tool.input.current?.click()}
                  onSelect={(index) =>
                    setMerge({ source: source.data, order, preview: order[index] })
                  }
                  onMove={(from, to) => {
                    setMerge({
                      source: source.data,
                      order: moveMergeFile(order, from, to),
                      preview,
                    });
                    tool.clearResult();
                  }}
                />
              </section>
            )}
            <VideoToolSettings
              mode={mode as VideoToolMode}
              info={info}
              options={options}
              cropAspect={cropAspect}
              busy={tool.busy}
              onUpdate={update}
              onCropAspectChange={setCropAspect}
              onProcess={process}
            />
          </>
        ))}
      {result && (
        <section
          className="panel video-tool-results"
          aria-label="Processed video output"
        >
          <h2>{result.outputs.length === 1 ? "Output" : "Video parts"}</h2>
          {result.outputs.length > 1 && (
            <SelectField
              label="Preview video part"
              value={String(partIndex)}
              options={result.outputs.map((output, index) => ({
                value: String(index),
                label: output.name,
              }))}
              onChange={(index) => setPartIndex(Number(index))}
            />
          )}
          {resultPreview && resultBlob?.type.startsWith("video/") && (
            <video
              key={resultPreview}
              className="file-tool-preview"
              src={resultPreview}
              controls
              preload="metadata"
              aria-label="Processed video preview"
            />
          )}
          {resultPreview && resultBlob?.type === "image/gif" && (
            <img
              className="file-tool-preview"
              src={resultPreview}
              alt="Animated GIF preview"
            />
          )}
          <ul className="batch-results">
            {result.outputs.map((output) => (
              <li className="batch-result" key={output.name}>
                <div>
                  <h3>{output.name}</h3>
                  <p>{(output.blob.size / (1024 * 1024)).toFixed(2)} MiB</p>
                </div>
                <div className="batch-file-actions">
                  <Button
                    variant="primary"
                    onClick={() => download(output.blob, output.name)}
                  >
                    Download
                  </Button>
                  {canShareFile(output.blob, output.name) && (
                    <Button onClick={() => void share(output)}>
                      Share or save file
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {shareError && (
            <p role="status" className="editor-status error">
              {shareError}
            </p>
          )}
        </section>
      )}
      {tool.busy && <Button onClick={tool.cancel}>Cancel processing</Button>}
    </FileToolLayout>
  );
}
