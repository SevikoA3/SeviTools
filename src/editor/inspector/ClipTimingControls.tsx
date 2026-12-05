import { clipTrack, type Clip } from "../../core/project";
import { NumberField } from "../../ui/primitives";
import { AudioClipControls } from "./AudioClipControls";

export function ClipTimingControls({
  clip,
  sourceDuration,
  update,
}: {
  clip: Clip;
  sourceDuration?: number;
  update: (patch: Partial<Clip>) => void;
}) {
  return (
    <>
      <h3>Clip timing</h3>
      <NumberField
        label={`${clip.kind === "audio" ? "Audio" : "Video"} track`}
        value={clipTrack(clip)}
        min={1}
        max={24}
        step={1}
        onChange={(track) => update({ track })}
      />
      <NumberField
        label="Timeline start (s)"
        value={clip.start}
        min={0}
        max={180 - (clip.out - clip.in)}
        onChange={(start) => update({ start })}
      />
      <div className="field-grid">
        <NumberField
          label="Source in (s)"
          value={clip.in}
          min={0}
          max={clip.out - 0.01}
          onChange={(v) => update({ in: v })}
        />
        <NumberField
          label="Source out (s)"
          value={clip.out}
          min={clip.in + 0.01}
          max={sourceDuration ?? 180}
          onChange={(out) => update({ out })}
        />
      </div>
      {clip.kind === "audio" && (
        <AudioClipControls clip={clip} update={update} />
      )}
    </>
  );
}
