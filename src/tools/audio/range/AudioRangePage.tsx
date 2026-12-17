import { useId, useState } from "react";
import { applyAudioRange } from "../../../core/audio-range";
import { createProject } from "../../../core/project";
import AudioWaveform, { type AudioSelection } from "../../../ui/AudioWaveform";
import { Button, NumberField } from "../../../ui/primitives";
import type { ToolPageProps } from "../../ToolPageProps";
import { AudioFileTool, type AudioSettingsProps } from "../AudioFileTool";
import { audioClip, audioOutput } from "../audio-processing";

function RangeSettings({
  source,
  clearResult,
  run,
  remove,
}: AudioSettingsProps & { remove: boolean }) {
  const seconds = source.asset.duration;
  const [range, setRange] = useState<AudioSelection>({
    start: 0,
    end: seconds,
  });
  const minimum = Math.min(0.01, seconds);
  const clip = audioClip(source);
  const removingEntireFile = remove && range.start === 0 && range.end === seconds;
  const rangeHint = useId();
  function update(selection: AudioSelection) {
    setRange(selection);
    clearResult();
  }
  return (
    <>
      <AudioWaveform
        loaded={source}
        clip={clip}
        selection={range}
        disabled={false}
        onChange={update}
      />
      <div className="field-grid">
        <NumberField
          label="Start time (s)"
          min={0}
          max={Math.max(0, range.end - minimum)}
          step={0.001}
          value={range.start}
          onChange={(start) => update({ ...range, start })}
        />
        <NumberField
          label="End time (s)"
          min={Math.min(seconds, range.start + minimum)}
          max={seconds}
          step={0.001}
          value={range.end}
          onChange={(end) => update({ ...range, end })}
        />
      </div>
      {removingEntireFile && (
        <p className="small muted-text" id={rangeHint}>
          Select a shorter range so some audio remains.
        </p>
      )}
      <Button
        variant="primary"
        disabled={removingEntireFile}
        aria-describedby={removingEntireFile ? rangeHint : undefined}
        onClick={() =>
          run(async (signal) => {
            const project = { ...createProject("audio"), clips: [clip] };
            const { clips } = applyAudioRange(
              project,
              clip.id,
              range.start,
              range.end,
              remove ? "delete" : "keep",
            );
            return [
              await audioOutput(
                source,
                clips,
                signal,
                remove ? "section-removed" : "trimmed",
              ),
            ];
          })
        }
      >
        {remove ? "Remove audio section" : "Trim audio"}
      </Button>
    </>
  );
}

export function TrimAudioPage(props: ToolPageProps) {
  return (
    <AudioFileTool
      {...props}
      hint="Keep the selected time range and save it as WAV."
    >
      {(settings) => <RangeSettings {...settings} remove={false} />}
    </AudioFileTool>
  );
}

export function RemoveAudioSectionPage(props: ToolPageProps) {
  return (
    <AudioFileTool
      {...props}
      hint="Cut out a time range and join the remaining audio into one WAV."
    >
      {(settings) => <RangeSettings {...settings} remove />}
    </AudioFileTool>
  );
}
