import { useState } from "react";
import {
  centerPixelCrop,
  type ImageSize,
  type PixelCrop,
} from "../../../core/image-crop";
import { download } from "../../../media/download";
import {
  Button,
  NumberField,
  SelectField,
  Switch,
} from "../../../ui/primitives";
import { FileToolLayout } from "../../FileToolLayout";
import type { ToolPageProps } from "../../ToolPageProps";
import { useFileTool } from "../../useFileTool";
import { usePreviewUrl } from "../../usePreviewUrl";
import { readImageSize } from "../image-source";
import { encodeImage } from "../encode-image";
import { CropSelection } from "../crop/CropSelection";

const presets = [
  { value: "1080x1080", label: "Square · 1080 × 1080" },
  { value: "1080x1920", label: "Story · 1080 × 1920" },
  { value: "1280x720", label: "Video thumbnail · 1280 × 720" },
];

export default function ImageResizerPage({
  title,
  onBack,
  onDirtyChange,
}: ToolPageProps) {
  const tool = useFileTool<ImageSize, Blob>(readImageSize, onDirtyChange);
  return (
    <FileToolLayout
      title={title}
      accept="image/*"
      hint="Resize a local image and save as PNG."
      tool={tool}
      onBack={onBack}
    >
      {tool.source && (
        <ResizeFields
          key={`${tool.source.file.name}/${tool.source.data.width}x${tool.source.data.height}`}
          tool={tool}
          source={tool.source.data}
          file={tool.source.file}
        />
      )}
    </FileToolLayout>
  );
}

function ResizeFields({
  tool,
  source,
  file,
}: {
  tool: ReturnType<typeof useFileTool<ImageSize, Blob>>;
  source: ImageSize;
  file: File;
}) {
  const [mode, setMode] = useState("pixels");
  const [width, setWidth] = useState(source.width);
  const [height, setHeight] = useState(source.height);
  const [scale, setScale] = useState(100);
  const [preset, setPreset] = useState(presets[0].value);
  const [lock, setLock] = useState(true);
  const [fit, setFit] = useState("crop");
  const [framing, setFraming] = useState<{
    file: File;
    aspect: number;
    crop: PixelCrop;
  }>();
  const [rotation, setRotation] = useState(0);
  const resultPreview = usePreviewUrl(tool.result);
  const aspect = source.width / source.height;
  const dimensions =
    mode === "percentage"
      ? [source.width, source.height].map((size) =>
          Math.max(1, Math.round((size * scale) / 100)),
        )
      : mode === "preset"
        ? preset.split("x").map(Number)
        : [width, height];
  const [outputWidth, outputHeight] = dimensions;
  const outputAspect = outputWidth / outputHeight;
  const fixedSize = mode === "preset" || (mode === "pixels" && !lock);
  const crop =
    fixedSize && fit === "crop"
      ? framing?.file === file && framing.aspect === outputAspect
        ? framing.crop
        : centerPixelCrop(source, outputAspect)
      : undefined;
  const validSize =
    outputWidth <= 8192 &&
    outputHeight <= 8192 &&
    outputWidth * outputHeight <= 16_777_216;

  function resize() {
    tool.process((file, _source, signal) =>
      encodeImage(
        file,
        {
          format: "image/png",
          quality: 1,
          width: outputWidth,
          height: outputHeight,
          crop,
          rotation: crop ? rotation : undefined,
          fit: fixedSize && fit === "contain" ? "contain" : undefined,
        },
        signal,
      ),
    );
  }

  return (
    <fieldset className="panel file-tool-settings" disabled={tool.busy}>
      <legend>Output size</legend>
      <SelectField
        label="Resize by"
        value={mode}
        options={[
          { value: "pixels", label: "Pixels" },
          { value: "percentage", label: "Percentage" },
          { value: "preset", label: "Preset" },
        ]}
        onChange={(value) => {
          setMode(value);
          tool.clearResult();
        }}
      />
      {mode === "pixels" && (
        <>
          <div className="field-grid">
            <NumberField
              label="Width (px)"
              value={width}
              min={1}
              max={8192}
              step={1}
              onChange={(next) => {
                setWidth(Math.round(next));
                if (lock) setHeight(Math.max(1, Math.round(next / aspect)));
                tool.clearResult();
              }}
            />
            <NumberField
              label="Height (px)"
              value={height}
              min={1}
              max={8192}
              step={1}
              onChange={(next) => {
                setHeight(Math.round(next));
                if (lock) setWidth(Math.max(1, Math.round(next * aspect)));
                tool.clearResult();
              }}
            />
          </div>
          <Switch
            label="Lock aspect ratio"
            checked={lock}
            onChange={(value) => {
              setLock(value);
              if (value) setHeight(Math.max(1, Math.round(width / aspect)));
              tool.clearResult();
            }}
          />
        </>
      )}
      {mode === "percentage" && (
        <NumberField
          label="Scale (%)"
          value={scale}
          min={1}
          max={400}
          step={1}
          onChange={(next) => {
            setScale(next);
            tool.clearResult();
          }}
        />
      )}
      {mode === "preset" && (
        <SelectField
          label="Size preset"
          value={preset}
          options={presets}
          onChange={(next) => {
            setPreset(next);
            tool.clearResult();
          }}
        />
      )}
      {fixedSize && (
        <SelectField
          label="Fit image"
          value={fit}
          onChange={(value) => {
            setFit(value);
            tool.clearResult();
          }}
          options={[
            { value: "crop", label: "Crop to fill" },
            { value: "contain", label: "Fit with transparent padding" },
            { value: "stretch", label: "Stretch to fill" },
          ]}
        />
      )}
      {crop && (
        <CropSelection
          file={file}
          source={source}
          crop={crop}
          aspect={outputAspect}
          rotation={rotation}
          onRotationChange={(value) => {
            setRotation(value);
            tool.clearResult();
          }}
          disabled={tool.busy}
          onChange={(value) => {
            setFraming({ file, aspect: outputAspect, crop: value });
            tool.clearResult();
          }}
        />
      )}
      <p className="small muted-text">
        {source.width} × {source.height} px → {outputWidth} × {outputHeight} px
      </p>
      <div className="compression-actions">
        {!validSize && (
          <p>Choose up to 8192 pixels per side and 16 megapixels total.</p>
        )}
        <Button variant="primary" onClick={resize} disabled={!validSize}>
          Resize image
        </Button>
        {tool.result && (
          <Button onClick={() => download(tool.result!, "resized.png")}>
            Download resized image
          </Button>
        )}
      </div>
      {resultPreview && (
        <img
          className="file-tool-preview"
          src={resultPreview}
          alt="Resized result"
        />
      )}
    </fieldset>
  );
}
