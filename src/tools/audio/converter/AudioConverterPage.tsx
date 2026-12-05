import { useEffect, useState } from "react";
import { createProject } from "../../../core/project";
import { availableFormats } from "../../../media/export";
import { Button, SelectField } from "../../../ui/primitives";
import type { ToolPageProps } from "../../ToolPageProps";
import { AudioFileTool, type AudioSettingsProps } from "../AudioFileTool";
import { audioClip, audioOutput, type AudioFormat } from "../audio-processing";

function ConverterSettings({ source, clearResult, run }: AudioSettingsProps) {
  const [format, setFormat] = useState<AudioFormat>("wav");
  const [options, setOptions] = useState([
    { value: "wav", label: "WAV · PCM 16-bit" },
  ]);
  useEffect(() => {
    let mounted = true;
    void availableFormats(createProject("audio"), 128_000)
      .then((choices) => {
        if (mounted) setOptions(choices);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);
  return (
    <>
      <SelectField
        label="Audio output format"
        value={format}
        options={options}
        onChange={(value) => {
          setFormat(value === "ogg" ? "ogg" : "wav");
          clearResult();
        }}
      />
      <Button
        variant="primary"
        onClick={() =>
          run(async (signal) => [
            await audioOutput(
              source,
              [audioClip(source)],
              signal,
              "converted",
              format,
            ),
          ])
        }
      >
        Convert audio
      </Button>
    </>
  );
}

export default function AudioConverterPage(props: ToolPageProps) {
  return (
    <AudioFileTool
      {...props}
      hint="Convert supported mono or stereo files to 48 kHz stereo WAV or Ogg Opus when available."
    >
      {(settings) => <ConverterSettings {...settings} />}
    </AudioFileTool>
  );
}
