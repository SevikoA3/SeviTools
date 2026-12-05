import { Fragment, useEffect, type ReactNode } from "react";
import { Button } from "../../ui/primitives";
import { FileToolLayout } from "../FileToolLayout";
import type { ToolPageProps } from "../ToolPageProps";
import { useFileTool } from "../useFileTool";
import { usePreviewUrl } from "../usePreviewUrl";
import { AudioOutputs } from "./AudioOutputs";
import {
  readAudio,
  type AudioOutput,
  type AudioSource,
} from "./audio-processing";

export type AudioSettingsProps = {
  source: AudioSource;
  run: (operation: (signal: AbortSignal) => Promise<AudioOutput[]>) => void;
  clearResult: () => void;
};

export function AudioFileTool({
  title,
  onBack,
  onDirtyChange,
  initialFile,
  onInitialFileConsumed,
  hint,
  children,
}: ToolPageProps & {
  hint: string;
  children: (props: AudioSettingsProps) => ReactNode;
}) {
  const tool = useFileTool<AudioSource, AudioOutput[]>(
    (file, signal) => readAudio(file, signal),
    onDirtyChange,
  );
  const preview = usePreviewUrl(tool.source?.file);
  useEffect(() => {
    if (initialFile) {
      tool.choose(initialFile);
      onInitialFileConsumed();
    }
  }, [initialFile]);
  return (
    <FileToolLayout
      title={title}
      accept="audio/*,.m4a,.flac,.ogg,.opus"
      hint={hint}
      tool={tool}
      onBack={onBack}
      fileLabel="Choose local audio"
    >
      {tool.source && (
        <fieldset
          className="panel file-tool-settings audio-tool-settings"
          disabled={tool.busy}
        >
          <legend>Audio settings</legend>
          <audio
            className="audio-tool-preview"
            src={preview}
            controls
            preload="metadata"
            aria-label="Source audio preview"
          />
          <p className="small muted-text">
            {tool.source.data.asset.duration.toFixed(3)} s
          </p>
          <Fragment key={tool.source.data.asset.id}>
            {children({
              source: tool.source.data,
              run: (operation) =>
                tool.process((_file, _source, signal) => operation(signal)),
              clearResult: tool.clearResult,
            })}
          </Fragment>
        </fieldset>
      )}
      {tool.busy && <Button onClick={tool.cancel}>Cancel processing</Button>}
      {tool.result && <AudioOutputs outputs={tool.result} />}
    </FileToolLayout>
  );
}
