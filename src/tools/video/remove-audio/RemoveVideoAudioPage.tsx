import { useId } from "react";
import { download } from "../../../media/download";
import { Button } from "../../../ui/primitives";
import { FileToolLayout } from "../../FileToolLayout";
import type { ToolPageProps } from "../../ToolPageProps";
import { useFileTool } from "../../useFileTool";
import { usePreviewUrl } from "../../usePreviewUrl";
import { removeVideoAudio, videoHasAudio } from "./remove-video-audio";

export default function RemoveVideoAudioPage({
  title,
  onBack,
  onDirtyChange,
}: ToolPageProps) {
  const tool = useFileTool<boolean, Awaited<ReturnType<typeof removeVideoAudio>>>(
    videoHasAudio,
    onDirtyChange,
  );
  const preview = usePreviewUrl(tool.result?.blob ?? tool.source?.file);
  const result = tool.result;
  const noAudio = tool.source?.data === false;
  const audioHint = useId();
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
          {!result && noAudio && (
            <p className="small muted-text" id={audioHint}>
              This video already has no audio track.
            </p>
          )}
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
                aria-describedby={noAudio ? audioHint : undefined}
                onClick={() =>
                  tool.process((file, _, signal) =>
                    removeVideoAudio(file, signal),
                  )
                }
              >
                {noAudio ? "Copy video without audio" : "Remove audio"}
              </Button>
            )}
          </div>
        </fieldset>
      )}
      {tool.busy && <Button onClick={tool.cancel}>Cancel processing</Button>}
    </FileToolLayout>
  );
}
