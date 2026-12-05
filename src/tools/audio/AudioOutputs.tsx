import { download } from "../../media/download";
import { Button } from "../../ui/primitives";
import { usePreviewUrl } from "../usePreviewUrl";
import type { AudioOutput } from "./audio-processing";
import "./audio-tool.css";

function AudioResult({ output }: { output: AudioOutput }) {
  const url = usePreviewUrl(output.blob);
  return (
    <div className="audio-tool-result">
      <audio
        controls
        src={url}
        preload="metadata"
        aria-label={`Preview ${output.name}`}
      />
      <Button onClick={() => download(output.blob, output.name)}>
        {output.label}
      </Button>
    </div>
  );
}

export function AudioOutputs({ outputs }: { outputs: AudioOutput[] }) {
  return (
    <section className="panel file-tool-settings" aria-label="Audio results">
      <p role="status">
        {outputs.length === 1
          ? "Audio is ready."
          : "Both audio parts are ready."}
      </p>
      {outputs.map((output) => (
        <AudioResult key={output.name} output={output} />
      ))}
    </section>
  );
}
