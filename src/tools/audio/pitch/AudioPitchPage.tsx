import { useState } from "react";
import { Button, NumberField } from "../../../ui/primitives";
import type { ToolPageProps } from "../../ToolPageProps";
import { AudioFileTool, type AudioSettingsProps } from "../AudioFileTool";
import { audioClip, audioOutput } from "../audio-processing";

function PitchSettings({ source, clearResult, run }: AudioSettingsProps) {
  const [pitchSemitones, setSemitones] = useState(0);
  const [pitchCents, setCents] = useState(0);
  return (
    <>
      <div className="field-grid">
        <NumberField
          label="Pitch (semitones)"
          min={-24}
          max={24}
          step={1}
          value={pitchSemitones}
          onChange={(value) => {
            setSemitones(Math.round(value));
            clearResult();
          }}
        />
        <NumberField
          label="Fine pitch (cents)"
          min={-100}
          max={100}
          step={1}
          value={pitchCents}
          onChange={(value) => {
            setCents(Math.round(value));
            clearResult();
          }}
        />
      </div>
      <Button
        variant="primary"
        onClick={() =>
          run(async (signal) => [
            await audioOutput(
              source,
              [{ ...audioClip(source), pitchSemitones, pitchCents }],
              signal,
              "pitch",
            ),
          ])
        }
      >
        Shift pitch
      </Button>
    </>
  );
}

export default function AudioPitchPage(props: ToolPageProps) {
  return (
    <AudioFileTool
      {...props}
      hint="Shift pitch in semitones and cents while keeping the same duration."
    >
      {(settings) => <PitchSettings {...settings} />}
    </AudioFileTool>
  );
}
