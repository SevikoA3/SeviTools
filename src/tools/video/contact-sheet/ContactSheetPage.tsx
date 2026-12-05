import { useState } from "react";
import { download } from "../../../media/download";
import { Button, SelectField } from "../../../ui/primitives";
import { FileToolLayout } from "../../FileToolLayout";
import type { ToolPageProps } from "../../ToolPageProps";
import { useFileTool } from "../../useFileTool";
import { usePreviewUrl } from "../../usePreviewUrl";
import { createContactSheet } from "./contact-sheet";

export default function ContactSheetPage({
  title,
  onBack,
  onDirtyChange,
}: ToolPageProps) {
  const tool = useFileTool<undefined, Blob>(
    async () => undefined,
    onDirtyChange,
  );
  const [count, setCount] = useState("9");
  const preview = usePreviewUrl(tool.result);
  return (
    <FileToolLayout
      title={title}
      accept="video/*,.mkv"
      hint="Create a timestamped thumbnail grid from one video up to 180 seconds."
      tool={tool}
      onBack={onBack}
    >
      {tool.source && (
        <fieldset className="panel file-tool-settings" disabled={tool.busy}>
          <legend>Thumbnail grid</legend>
          <SelectField
            label="Number of frames"
            value={count}
            options={["6", "9", "12", "18"].map((value) => ({
              value,
              label: value,
            }))}
            onChange={(value) => {
              setCount(value);
              tool.clearResult();
            }}
          />
          <div className="compression-actions">
            <Button
              variant="primary"
              onClick={() =>
                tool.process((file, _, signal) =>
                  createContactSheet(file, Number(count), signal),
                )
              }
            >
              Create contact sheet
            </Button>
            {tool.result && (
              <Button
                onClick={() => download(tool.result!, "contact-sheet.png")}
              >
                Download contact sheet
              </Button>
            )}
          </div>
          {tool.result && preview && (
            <img
              className="file-tool-preview"
              src={preview}
              alt="Timestamped frames from your video"
            />
          )}
        </fieldset>
      )}
    </FileToolLayout>
  );
}
