import { useState } from "react";
import type { ImageFormat } from "../../../media/image-compression";
import { download } from "../../../media/download";
import { Button, RangeField, SelectField } from "../../../ui/primitives";
import { FileToolLayout } from "../../FileToolLayout";
import type { ToolPageProps } from "../../ToolPageProps";
import { useFileTool } from "../../useFileTool";
import { usePreviewUrl } from "../../usePreviewUrl";
import { convertImage, inspectImage } from "./convert-image";

const formats = [
  { value: "image/png", label: "PNG" },
  { value: "image/jpeg", label: "JPEG" },
  { value: "image/webp", label: "WebP" },
];

export default function ImageConverterPage({
  title,
  onBack,
  onDirtyChange,
}: ToolPageProps) {
  const tool = useFileTool(inspectImage, onDirtyChange);
  const [format, setFormat] = useState<ImageFormat>();
  const [quality, setQuality] = useState(1);
  const [background, setBackground] = useState("default");
  const [color, setColor] = useState("#ffffff");
  const preview = usePreviewUrl(tool.source?.file);
  const sourced = tool.source?.data;
  const selected = format ?? sourced?.format ?? "image/png";
  function save() {
    tool.process(async (file, data, signal) => {
      const output = await convertImage(
        file,
        data.format,
        selected,
        quality,
        background === "color" ? color : undefined,
        signal,
      );
      signal.throwIfAborted();
      const extension = selected.split("/")[1];
      download(
        output,
        output === file
          ? file.name
          : `${file.name.replace(/\.[^.]+$/, "")}.${extension}`,
      );
    });
  }

  return (
    <FileToolLayout
      title={title}
      fileLabel="Choose image"
      accept="image/png,image/jpeg,image/webp"
      hint="Convert PNG, JPEG, or WebP and keep the original dimensions."
      tool={tool}
      onBack={onBack}
    >
      {preview && (
        <img className="file-tool-preview" src={preview} alt="Source image" />
      )}
      <fieldset
        className="panel file-tool-settings"
        disabled={!sourced || tool.busy}
      >
        <legend>Image output</legend>
        {sourced && (
          <p className="small muted-text">
            {sourced.width} × {sourced.height} px
          </p>
        )}
        <SelectField
          label="Image output format"
          value={selected}
          onChange={(value) => setFormat(value as ImageFormat)}
          options={formats}
        />
        {selected !== "image/png" && (
          <RangeField
            label="Quality"
            value={quality}
            min={0.1}
            max={1}
            step={0.01}
            onChange={setQuality}
          />
        )}
        <SelectField
          label="Image background"
          value={background}
          onChange={setBackground}
          options={[
            {
              value: "default",
              label:
                selected === "image/jpeg"
                  ? "White for transparent areas"
                  : "Preserve transparency",
            },
            { value: "color", label: "Custom color" },
          ]}
        />
        {background === "color" && (
          <label className="field">
            Background color
            <input
              type="color"
              value={color}
              onChange={(event) => setColor(event.currentTarget.value)}
            />
          </label>
        )}
        <div className="compression-actions">
          <Button variant="primary" onClick={save}>
            Download converted image
          </Button>
        </div>
      </fieldset>
    </FileToolLayout>
  );
}
