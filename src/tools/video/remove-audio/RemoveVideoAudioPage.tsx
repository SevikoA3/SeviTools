import { download } from "../../../media/download";
import { Button } from "../../../ui/primitives";
import { FileToolLayout } from "../../FileToolLayout";
import type { ToolPageProps } from "../../ToolPageProps";
import { useFileTool } from "../../useFileTool";
import { usePreviewUrl } from "../../usePreviewUrl";
import { removeVideoAudio } from "./remove-video-audio";

export default function RemoveVideoAudioPage({
  title,
  onBack,
  onDirtyChange,
}: ToolPageProps) {
  const tool = useFileTool<
    undefined,
    Awaited<ReturnType<typeof removeVideoAudio>>
  >(async () => undefined, onDirtyChange);
  const preview = usePreviewUrl(tool.result?.blob ?? tool.source?.file);
  const result = tool.result;
  return (
    <FileToolLayout
      title={title}
      accept="video/mp4,video/webm,.mp4,.webm"
      hint="Copy the primary video stream from an MP4 or WebM without re-encoding. Up to 180 seconds and 48 MiB of output."
      fileLabel="Choose local video"
      tool={tool}
      onBack={onBack}
    >
      {tool.source && (
        <fieldset className="panel file-tool-settings" disabled={tool.busy}>
          <legend>{result ? "Video without audio" : "Source video"}</legend>
          <video
            className="file-tool-preview"
            src={preview}
            controls
            preload="metadata"
            aria-label={
              result ? "Preview video without audio" : "Preview source video"
            }
          />
          <div className="compression-actions">
            {result ? (
              <Button
                variant="primary"
                onClick={() => download(result.blob, result.name)}
              >
                Download video without audio
              </Button>
            ) : (
              <Button
                variant="primary"
                onClick={() =>
                  tool.process((file, _, signal) =>
                    removeVideoAudio(file, signal),
                  )
                }
              >
                Remove audio
              </Button>
            )}
          </div>
        </fieldset>
      )}
      {tool.busy && <Button onClick={tool.cancel}>Cancel processing</Button>}
    </FileToolLayout>
  );
}
