import type { AudioRangeAction } from "../../core/audio-range";
import type { Clip } from "../../core/project";
import type { AudioSelection } from "../../ui/AudioWaveform";
import { Button, NumberField, SegmentedControl } from "../../ui/primitives";

export function AudioRangeControls({
  clip,
  selection,
  audioRangeAction,
  setAudioRangeAction,
  changeAudioSelection,
  seek,
  atClipLimit,
  applySelection,
}: {
  clip: Clip;
  selection: AudioSelection;
  audioRangeAction: AudioRangeAction;
  setAudioRangeAction: (value: AudioRangeAction) => void;
  changeAudioSelection: (selection: AudioSelection) => void;
  seek: (time: number) => Promise<void>;
  atClipLimit: boolean;
  applySelection: () => void;
}) {
  return (
    <section className="audio-range-controls" aria-label="Audio selection">
      <h3>Range selection</h3>
      <SegmentedControl
        label="Selection action"
        items={[
          { value: "keep", label: "Extract selection" },
          { value: "delete", label: "Delete selection" },
        ]}
        value={audioRangeAction}
        onChange={(value) => setAudioRangeAction(value as AudioRangeAction)}
      />
      <div className="field-grid">
        <NumberField
          label="Selection start (s)"
          value={selection.start}
          min={clip.in}
          max={selection.end - Math.min(0.01, clip.out - clip.in)}
          step={0.01}
          onChange={(start) => changeAudioSelection({ ...selection, start })}
        />
        <NumberField
          label="Selection end (s)"
          value={selection.end}
          min={selection.start + Math.min(0.01, clip.out - clip.in)}
          max={clip.out}
          step={0.01}
          onChange={(end) => changeAudioSelection({ ...selection, end })}
        />
      </div>
      <Button onClick={() => void seek(clip.start + selection.start - clip.in)}>
        Go to selection start
      </Button>
      <p className="small muted-text">
        {audioRangeAction === "keep"
          ? "Keep only this range in the selected clip, at its current timeline start."
          : "Remove this range and join the remaining parts of this clip. Other clips do not move."}
      </p>
      <Button
        variant={audioRangeAction === "delete" ? "danger" : "primary"}
        disabled={
          !!clip.link ||
          (audioRangeAction === "keep" &&
            selection.start === clip.in &&
            selection.end === clip.out) ||
          (audioRangeAction === "delete" &&
            selection.start > clip.in &&
            selection.end < clip.out &&
            atClipLimit)
        }
        onClick={applySelection}
      >
        Apply selection
      </Button>
      {atClipLimit && (
        <p className="small muted-text">
          Middle deletion needs an extra clip slot. The limit is 24 clips.
        </p>
      )}
    </section>
  );
}
