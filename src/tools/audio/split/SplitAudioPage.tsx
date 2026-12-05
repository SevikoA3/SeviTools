import { useState } from "react";
import { Button, NumberField } from "../../../ui/primitives";
import type { ToolPageProps } from "../../ToolPageProps";
import { AudioFileTool, type AudioSettingsProps } from "../AudioFileTool";
import { audioClip, audioOutput } from "../audio-processing";

function SplitSettings({ source, clearResult, run }: AudioSettingsProps) {
  const seconds = source.asset.duration;
  const boundary = Math.min(seconds / 2, 0.001);
  const [time, setTime] = useState(seconds / 2);
  return (
    <>
      <NumberField
        label="Split time (s)"
        min={boundary}
        max={seconds - boundary}
        step={0.001}
        value={time}
        onChange={(value) => {
          setTime(value);
          clearResult();
        }}
      />
      <Button
        variant="primary"
        onClick={() =>
          run(async (signal) => {
            const clip = audioClip(source);
            const first = await audioOutput(
              source,
              [{ ...clip, out: time }],
              signal,
              "part-1",
              "wav",
              "Download part 1 (WAV)",
            );
            const second = await audioOutput(
              source,
              [{ ...clip, in: time }],
              signal,
              "part-2",
              "wav",
              "Download part 2 (WAV)",
            );
            return [first, second];
          })
        }
      >
        Split audio
      </Button>
    </>
  );
}

export default function SplitAudioPage(props: ToolPageProps) {
  return (
    <AudioFileTool
      {...props}
      hint="Choose one split point and save each part as its own WAV."
    >
      {(settings) => <SplitSettings {...settings} />}
    </AudioFileTool>
  );
}
