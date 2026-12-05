import { useState } from "react";
import {
  centerPixelCrop,
  type ImageSize,
  type PixelCrop,
} from "../../../core/image-crop";
import { download } from "../../../media/download";
import type { ImageFormat } from "../../../media/image-compression";
import { Button, NumberField, SelectField } from "../../../ui/primitives";
import { FileToolLayout } from "../../FileToolLayout";
import type { ToolPageProps } from "../../ToolPageProps";
import { useFileTool } from "../../useFileTool";
import { encodeImage } from "../encode-image";
import { readImageSize } from "../image-source";
import { CropSelection } from "./CropSelection";

const ratios = [
  "1:1",
  "4:3",
  "3:2",
  "4:5",
  "5:4",
  "16:9",
  "9:16",
  "21:9",
  "2:3",
  "3:4",
];

export default function ImageCropPage({
  title,
  onBack,
  onDirtyChange,
}: ToolPageProps) {
  const tool = useFileTool<ImageSize, void>(readImageSize, onDirtyChange);
  const [selection, setSelection] = useState<{ file: File; crop: PixelCrop }>();
  const [imageRotation, setImageRotation] = useState<
    { file: File; degrees: number } | undefined
  >();
  const [ratio, setRatio] = useState("free");
  const [customWidth, setCustomWidth] = useState(1);
  const [customHeight, setCustomHeight] = useState(1);
  const [format, setFormat] = useState<ImageFormat>("image/png");
  const source = tool.source;
  const rotation =
    source && imageRotation?.file === source.file ? imageRotation.degrees : 0;
  const [numerator, denominator] = ratio.split(":").map(Number);
  const aspect =
    ratio === "free"
      ? undefined
      : ratio === "custom"
        ? customWidth / customHeight
        : numerator / denominator;
  const crop =
    source &&
    (selection?.file === source.file
      ? selection.crop
      : centerPixelCrop(
          source.data,
          aspect ?? source.data.width / source.data.height,
        ));

  function save() {
    if (!crop) return;
    tool.process(async (file, _size, signal) => {
      const result = await encodeImage(
        file,
        { crop, format, quality: 0.95, rotation },
        signal,
      );
      signal.throwIfAborted();
      download(
        result,
        `cropped.${format === "image/jpeg" ? "jpg" : format.split("/")[1]}`,
      );
    });
  }

  return (
    <FileToolLayout
      title={title}
      accept="image/png,image/jpeg,image/webp"
      hint="Drag the crop or enter exact pixel coordinates."
      tool={tool}
      onBack={onBack}
    >
      {source && crop && (
        <fieldset className="panel file-tool-settings" disabled={tool.busy}>
          <legend>Crop area</legend>
          <CropSelection
            file={source.file}
            source={source.data}
            crop={crop}
            aspect={aspect}
            aspectControl={
              <SelectField
                label="Crop aspect ratio"
                value={ratio}
                onChange={(value) => {
                  setRatio(value);
                  setSelection(undefined);
                }}
                options={[
                  { value: "free", label: "Free" },
                  ...ratios.map((value) => ({ value, label: value })),
                  { value: "custom", label: "Custom" },
                ]}
              />
            }
            aspectSettings={
              ratio === "custom" && (
                <div className="field-grid">
                  <NumberField
                    label="Ratio width"
                    value={customWidth}
                    min={1}
                    max={1000}
                    step={1}
                    onChange={(value) => {
                      setCustomWidth(value);
                      setSelection(undefined);
                    }}
                  />
                  <NumberField
                    label="Ratio height"
                    value={customHeight}
                    min={1}
                    max={1000}
                    step={1}
                    onChange={(value) => {
                      setCustomHeight(value);
                      setSelection(undefined);
                    }}
                  />
                </div>
              )
            }
            rotation={rotation}
            onRotationChange={(degrees) =>
              setImageRotation({ file: source.file, degrees })
            }
            onChange={(value) =>
              setSelection({ file: source.file, crop: value })
            }
            disabled={tool.busy}
          />
          <SelectField
            label="Output format"
            value={format}
            onChange={(value) => setFormat(value as ImageFormat)}
            options={[
              { value: "image/png", label: "PNG" },
              { value: "image/jpeg", label: "JPEG" },
              { value: "image/webp", label: "WebP" },
            ]}
          />
          <div className="compression-actions">
            <Button variant="primary" onClick={save}>
              Download cropped image
            </Button>
            <Button
              onClick={() => {
                setSelection(undefined);
                setImageRotation(undefined);
              }}
            >
              Reset crop
            </Button>
          </div>
        </fieldset>
      )}
    </FileToolLayout>
  );
}
