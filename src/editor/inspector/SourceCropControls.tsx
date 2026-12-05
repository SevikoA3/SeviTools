import { clamp, type Clip } from "../../core/project";
import { Button, NumberField, SelectField } from "../../ui/primitives";

export type ImageCropFields = {
  preset: string;
  custom: { width: number; height: number };
  setCustom: (next: { width: number; height: number }) => void;
  setAspect: (value: string, customAspect?: number) => void;
};

export function SourceCropControls({
  clip,
  imageCrop,
  changeCrop,
}: {
  clip: Clip;
  imageCrop?: ImageCropFields;
  changeCrop: (crop: Clip["crop"]) => void;
}) {
  return (
    <details>
      <summary>Source crop area</summary>
      {imageCrop && (
        <>
          <SelectField
            label="Crop aspect ratio"
            value={imageCrop.preset}
            onChange={imageCrop.setAspect}
            options={[
              { value: "free", label: "Free" },
              { value: "1/1", label: "1:1 · square" },
              { value: "4/3", label: "4:3" },
              { value: "3/2", label: "3:2" },
              { value: "16/9", label: "16:9" },
              { value: "9/16", label: "9:16" },
              { value: "custom", label: "Custom" },
            ]}
          />
          <div className="field-grid">
            {imageCrop.preset === "custom" && (
              <>
                <NumberField
                  label="Custom crop ratio width"
                  value={imageCrop.custom.width}
                  min={0.01}
                  max={1000}
                  onChange={(width) => {
                    const next = {
                      ...imageCrop.custom,
                      width,
                    };
                    imageCrop.setCustom(next);
                  }}
                />
                <NumberField
                  label="Custom crop ratio height"
                  value={imageCrop.custom.height}
                  min={0.01}
                  max={1000}
                  onChange={(height) => {
                    const next = {
                      ...imageCrop.custom,
                      height,
                    };
                    imageCrop.setCustom(next);
                  }}
                />
                <Button
                  type="button"
                  onClick={() =>
                    imageCrop.setAspect(
                      "custom",
                      imageCrop.custom.width / imageCrop.custom.height,
                    )
                  }
                >
                  Apply custom crop ratio
                </Button>
              </>
            )}
          </div>
          <p className="small muted-text">
            Applying a preset or custom ratio centers and trims the current
            crop, then matches output dimensions to the crop. Numeric crop
            bounds also set the output dimensions. Resize the output separately
            in Output canvas.
          </p>
        </>
      )}
      <div className="field-grid">
        {(["x", "y", "width", "height"] as const).map((k) => (
          <NumberField
            key={k}
            label={`Crop ${k} (%)`}
            min={k === "width" || k === "height" ? 0.1 : 0}
            max={100}
            value={clip.crop[k] * 100}
            onChange={(v) => {
              const crop = {
                ...clip.crop,
                [k]: v / 100,
              };
              crop.x = clamp(crop.x, 0, 0.999);
              crop.y = clamp(crop.y, 0, 0.999);
              crop.width = clamp(crop.width, 0.001, 1 - crop.x);
              crop.height = clamp(crop.height, 0.001, 1 - crop.y);
              changeCrop(crop);
            }}
          />
        ))}
      </div>
    </details>
  );
}
