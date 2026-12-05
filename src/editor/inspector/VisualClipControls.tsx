import type { Clip, Kind, Transform } from "../../core/project";
import { NumberField, Switch } from "../../ui/primitives";
import { ImageAdjustments } from "./ImageAdjustments";
import { SourceCropControls, type ImageCropFields } from "./SourceCropControls";

export function VisualClipControls({
  kind,
  clip,
  busy,
  ratio,
  setRatio,
  transform,
  update,
  imageCrop,
  changeCrop,
}: {
  kind: Kind;
  clip: Clip;
  busy: boolean;
  ratio: boolean;
  setRatio: (value: boolean) => void;
  transform: (patch: Partial<Transform>) => void;
  update: (patch: Partial<Clip>) => void;
  imageCrop?: ImageCropFields;
  changeCrop: (crop: Clip["crop"]) => void;
}) {
  return (
    <>
      <h3>Free transform</h3>
      <div className="field-grid">
        <NumberField
          label="Position X (px)"
          value={clip.transform.x}
          onChange={(x) => transform({ x })}
        />
        <NumberField
          label="Position Y (px)"
          value={clip.transform.y}
          onChange={(y) => transform({ y })}
        />
        <NumberField
          label="Width (px)"
          min={1}
          max={16384}
          value={clip.transform.width}
          onChange={(width) => transform({ width })}
        />
        <NumberField
          label="Height (px)"
          min={1}
          max={16384}
          value={clip.transform.height}
          onChange={(height) => transform({ height })}
        />
      </div>
      <Switch label="Lock aspect ratio" checked={ratio} onChange={setRatio} />
      <NumberField
        label="Rotation (°)"
        value={clip.transform.rotation}
        step={0.1}
        min={-36000}
        max={36000}
        onChange={(rotation) => transform({ rotation })}
      />
      {kind === "image" && clip.kind === "image" && (
        <ImageAdjustments clip={clip} busy={busy} update={update} />
      )}
      <SourceCropControls
        clip={clip}
        imageCrop={imageCrop}
        changeCrop={changeCrop}
      />
    </>
  );
}
