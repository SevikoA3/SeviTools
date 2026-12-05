import { useState } from "react";
import SpeechPanel from "../../../ui/SpeechPanel";
import { FileToolLayout } from "../../FileToolLayout";
import type { ToolPageProps } from "../../ToolPageProps";
import { useFileTool } from "../../useFileTool";
import { usePreviewUrl } from "../../usePreviewUrl";
import { readAudio, type AudioSource } from "../audio-processing";
import "../audio-tool.css";

export default function SpeechDenoisePage({
  title,
  onBack,
  onDirtyChange,
}: ToolPageProps) {
  const [running, setRunning] = useState(false);
  const tool = useFileTool<AudioSource, never>(
    (file, signal) => readAudio(file, signal),
    onDirtyChange,
    { disabled: running },
  );
  const preview = usePreviewUrl(tool.source?.file);
  const source = tool.source?.data;
  return (
    <FileToolLayout
      title={title}
      accept="audio/*,.m4a,.flac,.ogg,.opus"
      hint="Reduce noise in spoken audio and download a 16 kHz mono WAV."
      tool={{ ...tool, busy: tool.busy || running }}
      onBack={onBack}
      fileLabel="Choose local audio"
    >
      {source && (
        <section className="panel file-tool-settings">
          <audio
            className="audio-tool-preview"
            controls
            src={preview}
            preload="metadata"
            aria-label="Source audio preview"
          />
          <SpeechPanel
            disabled={tool.busy}
            key={source.asset.id}
            contextKey={source.asset.id}
            onBusyChange={setRunning}
            getAudio={() => {
              const { channels, rate } = source.pcm;
              const frames = Math.min(
                channels[0].length,
                Math.round(source.asset.duration * rate),
              );
              const samples = new Float32Array(frames);
              for (const channel of channels) {
                for (let i = 0; i < frames; i++)
                  samples[i] += channel[i] / channels.length;
              }
              return { samples, rate, in: 0, out: source.asset.duration };
            }}
          />
        </section>
      )}
    </FileToolLayout>
  );
}
