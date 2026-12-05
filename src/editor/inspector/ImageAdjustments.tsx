import { FlipHorizontal, FlipVertical } from "lucide-react";
import { Button, RangeField } from "../../ui/primitives";
import type { Clip } from "../../core/project";

export function ImageAdjustments({
  clip,
  busy,
  update,
}: {
  clip: Clip;
  busy: boolean;
  update: (patch: Partial<Clip>) => void;
}) {
  const adjustment = (
    key: "brightness" | "contrast" | "saturation" | "grayscale",
    value: number,
  ) => {
    if (!clip) return;
    const adjustments = {
      brightness: 100,
      contrast: 0,
      saturation: 0,
      grayscale: 0,
      ...clip.adjustments,
      [key]: value,
    };
    update({
      adjustments:
        adjustments.brightness === 100 &&
        adjustments.contrast === 0 &&
        adjustments.saturation === 0 &&
        adjustments.grayscale === 0
          ? undefined
          : adjustments,
    });
  };
  return (
    <>
      <div className="image-flip-actions" role="group" aria-label="Flip image">
        <Button
          variant="ghost"
          aria-label="Flip horizontal"
          aria-pressed={clip.flipX ?? false}
          disabled={busy}
          onClick={() => update({ flipX: !clip.flipX })}
        >
          <FlipHorizontal size={16} />
          <span>Flip horizontal</span>
        </Button>
        <Button
          variant="ghost"
          aria-label="Flip vertical"
          aria-pressed={clip.flipY ?? false}
          disabled={busy}
          onClick={() => update({ flipY: !clip.flipY })}
        >
          <FlipVertical size={16} />
          <span>Flip vertical</span>
        </Button>
      </div>
      <>
        <h3>Image adjustments</h3>
        <RangeField
          label="Brightness"
          min={0}
          max={200}
          value={clip.adjustments?.brightness ?? 100}
          unit="%"
          onChange={(value) => adjustment("brightness", value)}
        />
        <RangeField
          label="Contrast"
          min={0}
          max={200}
          value={100 + (clip.adjustments?.contrast ?? 0)}
          unit="%"
          onChange={(value) => adjustment("contrast", value - 100)}
        />
        <RangeField
          label="Saturation"
          min={0}
          max={200}
          value={100 + (clip.adjustments?.saturation ?? 0)}
          unit="%"
          onChange={(value) => adjustment("saturation", value - 100)}
        />
        <RangeField
          label="Grayscale"
          min={0}
          max={100}
          value={clip.adjustments?.grayscale ?? 0}
          unit="%"
          onChange={(value) => adjustment("grayscale", value)}
        />
      </>
    </>
  );
}
