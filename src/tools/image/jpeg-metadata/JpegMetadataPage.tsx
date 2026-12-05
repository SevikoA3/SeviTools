import { download } from "../../../media/download";
import { Button } from "../../../ui/primitives";
import { FileToolLayout } from "../../FileToolLayout";
import type { ToolPageProps } from "../../ToolPageProps";
import { useFileTool } from "../../useFileTool";
import { inspectJpeg } from "./jpeg-metadata";

export default function JpegMetadataPage({
  title,
  onBack,
  onDirtyChange,
}: ToolPageProps) {
  const tool = useFileTool(inspectJpeg, onDirtyChange);
  const data = tool.source?.data;
  return (
    <FileToolLayout
      title={title}
      accept="image/jpeg,.jpg,.jpeg"
      hint="Inspect GPS tags and strip EXIF and XMP from a local JPEG."
      tool={tool}
      onBack={onBack}
    >
      {data && (
        <section className="panel file-tool-settings">
          <h2>Location metadata</h2>
          <ul>
            <li>
              {data.hasGps
                ? "EXIF GPS data detected"
                : "No EXIF GPS directory detected"}
            </li>
            <li>
              {data.locations.length
                ? `XMP fields: ${data.locations.join(", ")}`
                : data.hasXmp
                  ? "XMP detected"
                  : "No XMP detected"}
            </li>
          </ul>
          <p className="small muted-text">
            The cleaned copy strips EXIF and XMP segments, retains orientation
            and the color profile, and copies the encoded picture. Other
            metadata formats are outside this removal scope.
          </p>
          <div className="compression-actions">
            <Button
              variant="primary"
              onClick={() => download(data.cleaned, "cleaned.jpg")}
            >
              Download cleaned JPEG
            </Button>
          </div>
        </section>
      )}
    </FileToolLayout>
  );
}
