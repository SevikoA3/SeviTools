import { useState } from "react";
import { Button } from "../../../ui/primitives";
import { FileToolLayout } from "../../FileToolLayout";
import type { ToolPageProps } from "../../ToolPageProps";
import { useFileTool } from "../../useFileTool";
import { imagePalette } from "./image-palette";
import "./palette.css";

export default function ImagePalettePage({
  title,
  onBack,
  onDirtyChange,
}: ToolPageProps) {
  const tool = useFileTool(imagePalette, onDirtyChange);
  const [feedback, setFeedback] = useState("");
  const colors = tool.source?.data;
  async function copy(color: string) {
    try {
      await navigator.clipboard.writeText(color);
      setFeedback(`Copied ${color}.`);
    } catch {
      setFeedback(`Could not copy. Select and copy ${color} manually.`);
    }
  }
  return (
    <FileToolLayout
      title={title}
      accept="image/*"
      hint="Find up to five dominant colors in a local image."
      tool={tool}
      onBack={onBack}
    >
      {colors && (
        <section className="panel file-tool-settings">
          <h2>Dominant colors</h2>
          {colors.length ? (
            <ul className="palette-colors">
              {colors.map((color) => (
                <li key={color}>
                  <span
                    className="palette-swatch"
                    style={{ backgroundColor: color }}
                    aria-hidden="true"
                  />
                  <Button
                    aria-label={`Copy ${color}`}
                    onClick={() => void copy(color)}
                  >
                    {color}
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p>The image has no visible pixels.</p>
          )}
          <p role="status">
            {colors.some((color) => feedback.includes(color)) ? feedback : ""}
          </p>
        </section>
      )}
    </FileToolLayout>
  );
}
