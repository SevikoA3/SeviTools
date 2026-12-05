import { useState } from "react";
import { download } from "../../../media/download";
import { Button, NumberField } from "../../../ui/primitives";
import { FileToolLayout } from "../../FileToolLayout";
import type { ToolPageProps } from "../../ToolPageProps";
import { useFileTool } from "../../useFileTool";
import { normalizeAudio } from "./normalize-audio";

export default function AudioNormalizerPage({
  title,
  onBack,
  onDirtyChange,
}: ToolPageProps) {
  const tool = useFileTool<undefined, Blob>(
    async () => undefined,
    onDirtyChange,
  );
  const [target, setTarget] = useState(-1);
  return (
    <FileToolLayout
      title={title}
      accept="audio/*"
      hint="Set the peak of mono or stereo audio and save a WAV."
      tool={tool}
      onBack={onBack}
    >
      {tool.source && (
        <fieldset className="panel file-tool-settings" disabled={tool.busy}>
          <legend>Level</legend>
          <NumberField
            label="Target peak (dBFS)"
            min={-60}
            max={0}
            step={0.1}
            value={target}
            onChange={(value) => {
              setTarget(value);
              tool.clearResult();
            }}
          />
          <p className="small muted-text">
            Both channels receive the same gain. Silence stays silent.
          </p>
          <div className="compression-actions">
            <Button
              variant="primary"
              onClick={() =>
                tool.process((file, _, signal) =>
                  normalizeAudio(file, target, signal),
                )
              }
            >
              Normalize audio
            </Button>
            {tool.result && (
              <Button onClick={() => download(tool.result!, "normalized.wav")}>
                Download normalized WAV
              </Button>
            )}
          </div>
        </fieldset>
      )}
    </FileToolLayout>
  );
}
