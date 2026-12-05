import { Button, NumberField, SelectField } from "../../ui/primitives";
import type {
  VideoInfo,
  VideoToolMode,
  VideoToolOptions,
} from "../../media/video-tools";

function centeredCrop(width: number, height: number, ratio: number) {
  if (width / height > ratio) {
    const cropWidth = Math.floor(height * ratio);
    return {
      x: Math.floor((width - cropWidth) / 2),
      y: 0,
      width: cropWidth,
      height,
    };
  }
  const cropHeight = Math.floor(width / ratio);
  return {
    x: 0,
    y: Math.floor((height - cropHeight) / 2),
    width,
    height: cropHeight,
  };
}

export function VideoToolSettings({
  mode,
  info,
  options,
  cropAspect,
  busy,
  onUpdate,
  onCropAspectChange,
  onProcess,
}: {
  mode: VideoToolMode;
  info: VideoInfo;
  options: VideoToolOptions;
  cropAspect: string;
  busy: boolean;
  onUpdate: (patch: Partial<VideoToolOptions>) => void;
  onCropAspectChange: (value: string) => void;
  onProcess: () => void;
}) {
  const crop = options.crop ?? {
    x: 0,
    y: 0,
    width: info.width,
    height: info.height,
  };

  function applyCropRatio(value: string) {
    onCropAspectChange(value);
    if (value === "free") return;
    const [width, height] = value.split(":").map(Number);
    onUpdate({ crop: centeredCrop(info.width, info.height, width / height) });
  }

  return (
    <fieldset
      className="panel file-tool-settings video-tool-options"
      disabled={busy}
    >
      <legend>
        {mode === "remove-metadata" ? "Metadata removal" : "Settings"}
      </legend>
      {mode === "compress" && (
        <NumberField
          label="Target size (MiB)"
          min={0.5}
          max={48}
          step={0.5}
          value={options.targetMiB ?? 10}
          onChange={(targetMiB) => onUpdate({ targetMiB })}
        />
      )}
      {mode === "resize" && (
        <div className="field-grid">
          <NumberField
            label="Maximum width (px)"
            min={2}
            max={1920}
            step={2}
            value={options.width ?? Math.min(info.width, 1920)}
            onChange={(width) => onUpdate({ width })}
          />
          <NumberField
            label="Maximum height (px)"
            min={2}
            max={1080}
            step={2}
            value={options.height ?? Math.min(info.height, 1080)}
            onChange={(height) => onUpdate({ height })}
          />
        </div>
      )}
      {mode === "crop" && (
        <>
          <SelectField
            label="Crop aspect ratio"
            value={cropAspect}
            onChange={applyCropRatio}
            options={[
              { value: "free", label: "Free crop" },
              { value: "16:9", label: "16:9 landscape" },
              { value: "9:16", label: "9:16 portrait" },
              { value: "1:1", label: "1:1 square" },
              { value: "4:3", label: "4:3" },
              { value: "4:5", label: "4:5 portrait" },
            ]}
          />
          <div className="field-grid">
            <NumberField
              label="Crop left (px)"
              min={0}
              max={info.width - 2}
              step={1}
              value={crop.x}
              onChange={(x) => {
                onCropAspectChange("free");
                onUpdate({ crop: { ...crop, x } });
              }}
            />
            <NumberField
              label="Crop top (px)"
              min={0}
              max={info.height - 2}
              step={1}
              value={crop.y}
              onChange={(y) => {
                onCropAspectChange("free");
                onUpdate({ crop: { ...crop, y } });
              }}
            />
            <NumberField
              label="Crop width (px)"
              min={2}
              max={info.width}
              step={1}
              value={crop.width}
              onChange={(width) => {
                onCropAspectChange("free");
                onUpdate({ crop: { ...crop, width } });
              }}
            />
            <NumberField
              label="Crop height (px)"
              min={2}
              max={info.height}
              step={1}
              value={crop.height}
              onChange={(height) => {
                onCropAspectChange("free");
                onUpdate({ crop: { ...crop, height } });
              }}
            />
          </div>
        </>
      )}
      {mode === "rotate" && (
        <SelectField
          label="Clockwise rotation"
          value={String(options.rotation ?? 90)}
          onChange={(rotation) =>
            onUpdate({ rotation: Number(rotation) as 0 | 90 | 180 | 270 })
          }
          options={[
            { value: "90", label: "90°" },
            { value: "180", label: "180°" },
            { value: "270", label: "270°" },
          ]}
        />
      )}
      {mode === "flip" && (
        <div className="video-tool-flips">
          <label>
            <input
              type="checkbox"
              checked={options.flipHorizontal ?? true}
              onChange={(event) =>
                onUpdate({ flipHorizontal: event.target.checked })
              }
            />{" "}
            Flip horizontally
          </label>
          <label>
            <input
              type="checkbox"
              checked={options.flipVertical ?? false}
              onChange={(event) =>
                onUpdate({ flipVertical: event.target.checked })
              }
            />{" "}
            Flip vertically
          </label>
        </div>
      )}
      {mode === "split" && (
        <NumberField
          label="Part duration (seconds)"
          min={0.1}
          max={180}
          step={0.1}
          value={options.partDuration ?? 30}
          onChange={(partDuration) => onUpdate({ partDuration })}
        />
      )}
      {mode === "gif" && (
        <NumberField
          label="GIF duration (seconds)"
          min={0.5}
          max={5}
          step={0.5}
          value={options.gifDuration ?? 3}
          onChange={(gifDuration) => onUpdate({ gifDuration })}
        />
      )}
      {mode === "speed" && (
        <SelectField
          label="Playback speed"
          value={String(options.speed ?? 1)}
          onChange={(speed) => onUpdate({ speed: Number(speed) })}
          options={[0.5, 0.75, 1, 1.25, 1.5, 2].map((speed) => ({
            value: String(speed),
            label: String(speed) + "×",
          }))}
        />
      )}
      {mode === "remove-metadata" && (
        <p className="muted-text">
          The video will be re-encoded without descriptive tags. Picture and
          audio are retained where supported.
        </p>
      )}
      <Button variant="primary" disabled={busy} busy={busy} onClick={onProcess}>
        {mode === "remove-metadata"
          ? "Remove metadata"
          : mode === "gif"
            ? "Create GIF"
            : mode === "merge"
              ? "Merge videos"
              : mode === "split"
                ? "Split video"
                : "Process video"}
      </Button>
    </fieldset>
  );
}
