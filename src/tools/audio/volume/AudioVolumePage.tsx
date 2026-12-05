import { useState } from "react";
import { Button, NumberField } from "../../../ui/primitives";
import type { ToolPageProps } from "../../ToolPageProps";
import { AudioFileTool, type AudioSettingsProps } from "../AudioFileTool";
import { audioClip, audioOutput } from "../audio-processing";

function VolumeSettings({ source, clearResult, run }: AudioSettingsProps) {
  const [volume, setVolume] = useState(100);
  return (
    <>
      <NumberField
        label="Volume (%)"
        min={0}
        max={200}
        step={1}
        value={volume}
        onChange={(value) => {
          setVolume(value);
          clearResult();
        }}
      />
      <Button
        variant="primary"
        onClick={() =>
          run(async (signal) => [
            await audioOutput(
              source,
              [{ ...audioClip(source), gain: volume / 100 }],
              signal,
              "volume",
            ),
          ])
        }
      >
        Adjust volume
      </Button>
    </>
  );
}

export default function AudioVolumePage(props: ToolPageProps) {
  return (
    <AudioFileTool
      {...props}
      hint="Raise or lower both channels equally. Set volume to 0% to mute the audio."
    >
      {(settings) => <VolumeSettings {...settings} />}
    </AudioFileTool>
  );
}
