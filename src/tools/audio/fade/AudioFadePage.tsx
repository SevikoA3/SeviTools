import { useState } from "react";
import { Button, NumberField } from "../../../ui/primitives";
import type { ToolPageProps } from "../../ToolPageProps";
import { AudioFileTool, type AudioSettingsProps } from "../AudioFileTool";
import { audioClip, audioOutput } from "../audio-processing";

function FadeSettings({ source, clearResult, run }: AudioSettingsProps) {
  const [fadeIn, setFadeIn] = useState(0);
  const [fadeOut, setFadeOut] = useState(0);
  return (
    <>
      <div className="field-grid">
        <NumberField
          label="Fade in (s)"
          min={0}
          max={source.asset.duration}
          step={0.01}
          value={fadeIn}
          onChange={(value) => {
            setFadeIn(value);
            clearResult();
          }}
        />
        <NumberField
          label="Fade out (s)"
          min={0}
          max={source.asset.duration}
          step={0.01}
          value={fadeOut}
          onChange={(value) => {
            setFadeOut(value);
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
              [{ ...audioClip(source), fadeIn, fadeOut }],
              signal,
              "fades",
            ),
          ])
        }
      >
        Apply fades
      </Button>
    </>
  );
}

export default function AudioFadePage(props: ToolPageProps) {
  return (
    <AudioFileTool
      {...props}
      hint="Set the fade-in and fade-out lengths independently."
    >
      {(settings) => <FadeSettings {...settings} />}
    </AudioFileTool>
  );
}
