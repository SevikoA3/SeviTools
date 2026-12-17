import { useState } from "react";
import { LIMITS } from "../../../media/limits";
import { Button, NumberField } from "../../../ui/primitives";
import { FileToolLayout } from "../../FileToolLayout";
import { MergeFileList, moveMergeFile } from "../../MergeFileList";
import type { ToolPageProps } from "../../ToolPageProps";
import { useFileTool } from "../../useFileTool";
import { usePreviewUrl } from "../../usePreviewUrl";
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
  const [entries, setEntries] = useState<{
    source: AudioSource;
    clip: ReturnType<typeof audioClip>;
    customStart?: number;
  }[]>(() => sources.map((source) => ({ source, clip: audioClip(source) })));
  const [previewId, setPreviewId] = useState(sources[0].asset.id);
  const previewIndex = entries.findIndex(({ source }) => source.asset.id === previewId);
  const previewUrl = usePreviewUrl(entries[previewIndex]?.source.asset.file);
  let nextStart = 0;
  const clips = entries.map(({ clip, customStart }) => {
    const start = customStart ?? Math.min(nextStart, LIMITS.seconds - clip.out);
    nextStart += clip.out;
    return { ...clip, start };
  });
  const overLimit = nextStart > LIMITS.seconds;
  return (
    <fieldset className="panel file-tool-settings" disabled={tool.busy}>
      <legend>Clip timing and volume</legend>
      {previewUrl && (
        <audio
          key={previewUrl}
          className="audio-tool-preview"
          src={previewUrl}
          controls
          preload="metadata"
          aria-label="Source audio preview"
        />
      )}
      {overLimit && (
        <p className="small muted-text">
          Total source length exceeds 180 s. Later clips overlap to fit the
          output limit.
        </p>
      )}
      {entries.some(({ customStart }) => customStart !== undefined) && (
        <p className="small muted-text merge-file-hint">
          Clips with an edited start time keep that time when reordered.
        </p>
      )}
      <MergeFileList
        files={entries.map(({ source, clip }) => ({
          id: source.asset.id,
          name: source.asset.name,
          duration: clip.out,
        }))}
        selectedIndex={previewIndex}
        disabled={tool.busy}
        onReplace={() => tool.input.current?.click()}
        onSelect={(index) => setPreviewId(entries[index].source.asset.id)}
        onMove={(from, to) => {
          setEntries((current) => moveMergeFile(current, from, to));
          tool.clearResult();
        }}
        renderDetails={(index) => {
          const clip = clips[index];
          const update = (settings: { start?: number; gain?: number }) => {
            setEntries((current) => current.map((entry) =>
              entry.clip.id === clip.id
                ? {
                    ...entry,
                    customStart: settings.start ?? entry.customStart,
                    clip: { ...entry.clip, gain: settings.gain ?? entry.clip.gain },
                  }
                : entry,
            ));
            tool.clearResult();
          };
          return (
            <div className="audio-mix-row">
              <NumberField
                label={`Clip ${index + 1} start (s)`}
                min={0}
                max={LIMITS.seconds - clip.out}
                step={0.01}
                value={clip.start}
                onChange={(start) => {
                  // NumberField displays four decimals even for sample-accurate starts.
                  if (start !== clip.start && start !== Number(clip.start.toFixed(4)))
                    update({ start });
                }}
              />
              <NumberField
                label={`Clip ${index + 1} volume (%)`}
                min={0}
                max={200}
                step={1}
                value={clip.gain * 100}
                onChange={(volume) => {
                  if (volume !== clip.gain * 100) update({ gain: volume / 100 });
                }}
              />
            </div>
          );
        }}
      />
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
      replaceInContent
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
