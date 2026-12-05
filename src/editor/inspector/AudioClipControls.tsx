import type { Clip } from "../../core/project";
import { Button, RangeField, Switch, NumberField } from "../../ui/primitives";

export function AudioClipControls({
  clip,
  update,
}: {
  clip: Clip;
  update: (patch: Partial<Clip>) => void;
}) {
  return (
    <>
      <h3>Pitch</h3>
      <div className="field-grid">
        <NumberField
          label="Pitch (semitones)"
          min={-24}
          max={24}
          step={1}
          value={clip.pitchSemitones ?? 0}
          onChange={(pitchSemitones) =>
            update({
              pitchSemitones: Math.round(pitchSemitones),
            })
          }
        />
        <NumberField
          label="Fine pitch (cents)"
          min={-100}
          max={100}
          step={1}
          value={clip.pitchCents ?? 0}
          onChange={(pitchCents) =>
            update({
              pitchCents: Math.round(pitchCents),
            })
          }
        />
      </div>
      <p className="small muted-text">
        100 cents = 1 semitone. Tempo and duration stay unchanged. Applies to
        this clip in preview and export. Pitch preview is prepared locally
        before playback; extreme shifts may sound processed.
      </p>
      <Button
        disabled={!(clip.pitchSemitones || clip.pitchCents)}
        onClick={() => update({ pitchSemitones: 0, pitchCents: 0 })}
      >
        Reset pitch
      </Button>
      <h3>Audio mix</h3>
      <RangeField
        label="Volume"
        min={0}
        max={2}
        step={0.01}
        unit="×"
        value={clip.gain}
        onChange={(gain) => update({ gain })}
      />
      <Switch
        label="Mute clip"
        checked={clip.muted}
        onChange={(muted) => update({ muted })}
      />
      <div className="field-grid">
        <NumberField
          label="Fade-in (s)"
          value={clip.fadeIn}
          min={0}
          max={clip.out - clip.in}
          onChange={(fadeIn) => update({ fadeIn })}
        />
        <NumberField
          label="Fade-out (s)"
          value={clip.fadeOut}
          min={0}
          max={clip.out - clip.in}
          onChange={(fadeOut) => update({ fadeOut })}
        />
      </div>
    </>
  );
}
