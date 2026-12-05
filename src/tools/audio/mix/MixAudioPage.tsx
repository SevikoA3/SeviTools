import { useState } from "react";
import { LIMITS } from "../../../media/limits";
import { Button, NumberField } from "../../../ui/primitives";
import { FileToolLayout } from "../../FileToolLayout";
import type { ToolPageProps } from "../../ToolPageProps";
import { useFileTool } from "../../useFileTool";
import { AudioOutputs } from "../AudioOutputs";
import {
  audioClip,
  readAudio,
  renderAudio,
  type AudioOutput,
  type AudioSource,
} from "../audio-processing";

async function readSources(first: File, signal: AbortSignal, rest: File[]) {
  if (!rest.length || rest.length >= LIMITS.assets)
    throw new Error("Choose between 2 and 12 audio files together.");
  let bytes = 0;
  const sources: AudioSource[] = [];
  for (const file of [first, ...rest]) {
    const source = await readAudio(file, signal, bytes);
    bytes += source.pcm.channels.reduce(
      (size, channel) => size + channel.byteLength,
      0,
    );
    sources.push(source);
  }
  return sources;
}

function MixSettings({
  sources,
  tool,
}: {
  sources: AudioSource[];
  tool: ReturnType<typeof useFileTool<AudioSource[], AudioOutput[]>>;
}) {
  const [clips, setClips] = useState(() => {
    let next = 0;
    return sources.map((source) => {
      const clip = audioClip(source);
      clip.start = Math.min(next, LIMITS.seconds - clip.out);
      next += clip.out;
      return clip;
    });
  });
  const overLimit =
    sources.reduce((seconds, source) => seconds + source.asset.duration, 0) >
    LIMITS.seconds;
  return (
    <fieldset className="panel file-tool-settings" disabled={tool.busy}>
      <legend>Clip timing and volume</legend>
      {overLimit && (
        <p className="small muted-text">
          Total source length exceeds 180 s. Later clips overlap to fit the
          output limit.
        </p>
      )}
      {clips.map((clip, index) => {
        const update = (settings: { start?: number; gain?: number }) => {
          setClips((previous) =>
            previous.map((item) =>
              item.id === clip.id ? { ...item, ...settings } : item,
            ),
          );
          tool.clearResult();
        };
        return (
          <div className="audio-mix-row" key={clip.id}>
            <strong>
              {sources[index].asset.name} · {clip.out.toFixed(2)} s
            </strong>
            <NumberField
              label={`Clip ${index + 1} start (s)`}
              min={0}
              max={LIMITS.seconds - clip.out}
              step={0.01}
              value={clip.start}
              onChange={(start) => update({ start })}
            />
            <NumberField
              label={`Clip ${index + 1} volume (%)`}
              min={0}
              max={200}
              step={1}
              value={clip.gain * 100}
              onChange={(volume) => update({ gain: volume / 100 })}
            />
          </div>
        );
      })}
      <Button
        variant="primary"
        onClick={() =>
          tool.process(async (_file, data, signal) => [
            {
              blob: await renderAudio(data, clips, "wav", signal),
              name: "audio-mix.wav",
              label: "Download WAV",
            },
          ])
        }
      >
        Mix audio
      </Button>
    </fieldset>
  );
}

export default function MixAudioPage({
  title,
  onBack,
  onDirtyChange,
}: ToolPageProps) {
  const tool = useFileTool<AudioSource[], AudioOutput[]>(
    readSources,
    onDirtyChange,
    { multiple: true },
  );
  return (
    <FileToolLayout
      title={title}
      accept="audio/*,.m4a,.flac,.ogg,.opus"
      hint="Choose 2 to 12 audio files. Change their start times to overlap or leave gaps."
      tool={tool}
      onBack={onBack}
      fileLabel="Choose local audio files"
      multiple
    >
      {tool.source && (
        <MixSettings
          key={tool.source.data[0].asset.id}
          sources={tool.source.data}
          tool={tool}
        />
      )}
      {tool.busy && <Button onClick={tool.cancel}>Cancel processing</Button>}
      {tool.result && <AudioOutputs outputs={tool.result} />}
    </FileToolLayout>
  );
}
