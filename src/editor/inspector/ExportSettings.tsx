import type { Asset, Project } from "../../core/project";
import { NumberField, RangeField, SelectField } from "../../ui/primitives";

export function ExportSettings({
  project,
  primarySource,
  copyEligible,
  format,
  formats,
  onFormat,
  quality,
  onQuality,
  bitrate,
  onBitrate,
  commit,
}: {
  project: Project;
  primarySource?: Asset;
  copyEligible: boolean;
  format: string;
  formats: { value: string; label: string }[];
  onFormat: (value: string) => void;
  quality: number;
  onQuality: (value: number) => void;
  bitrate: number;
  onBitrate: (value: number) => void;
  commit: (project: Project) => void;
}) {
  const { kind } = project;
  const formatOptions = formats.some((o) => o.value === format)
    ? formats
    : [
        {
          value: format,
          label: `${format} · ${copyEligible ? "original copy only" : "encoder unavailable"}`,
        },
        ...formats,
      ];
  return (
    <>
      {kind === "audio" ? (
        <h3>Audio export</h3>
      ) : (
        <>
          <h3>Output canvas</h3>
          <div className="field-grid">
            <NumberField
              label="Output width (px)"
              value={project.width}
              min={2}
              max={
                kind === "video"
                  ? Math.max(1920, primarySource?.width ?? 0)
                  : 8192
              }
              step={kind === "video" ? 2 : 1}
              onChange={(v) =>
                commit({
                  ...project,
                  width:
                    Math.round(v / (kind === "video" ? 2 : 1)) *
                    (kind === "video" ? 2 : 1),
                })
              }
            />
            <NumberField
              label="Output height (px)"
              value={project.height}
              min={2}
              max={
                kind === "video"
                  ? Math.max(1080, primarySource?.height ?? 0)
                  : 8192
              }
              step={kind === "video" ? 2 : 1}
              onChange={(v) =>
                commit({
                  ...project,
                  height:
                    Math.round(v / (kind === "video" ? 2 : 1)) *
                    (kind === "video" ? 2 : 1),
                })
              }
            />
          </div>
          <SelectField
            label="Background"
            value={project.background}
            options={[
              {
                value: "transparent",
                label: "Transparent (images)",
              },
              { value: "#ffffff", label: "White" },
              { value: "#000000", label: "Black" },
            ]}
            onChange={(background) => commit({ ...project, background })}
          />
        </>
      )}
      <SelectField
        label="Export format"
        value={format}
        options={formatOptions}
        onChange={onFormat}
        hint={
          !formats.some((o) => o.value === format)
            ? "Source format is preserved. Unedited media can be copied; to re-encode, explicitly choose an available encoder. No silent format substitution."
            : kind === "audio"
              ? "WAV and supported Ogg encoders process the current mix on this device."
              : primarySource
                ? "The default follows the source format. Adding media does not change this selection."
                : "Only formats that pass the codec check are shown."
        }
      />
      {kind === "image" ? (
        <RangeField
          label="JPEG / WebP quality"
          min={0.1}
          max={1}
          step={0.01}
          value={quality}
          onChange={onQuality}
        />
      ) : kind === "video" ? (
        <SelectField
          label="Video bitrate"
          value={String(bitrate)}
          onChange={(v) => onBitrate(Number(v))}
          options={[
            ...(primarySource?.videoBitrate
              ? [
                  {
                    value: String(primarySource.videoBitrate),
                    label: "Same as video",
                  },
                ]
              : []),
            ...(![
              1000000,
              4000000,
              8000000,
              primarySource?.videoBitrate,
            ].includes(bitrate)
              ? [
                  {
                    value: String(bitrate),
                    label: `${bitrate.toLocaleString("en-US")} bps · custom`,
                  },
                ]
              : []),
            ...[
              { value: "1000000", label: "1 Mbps · smaller" },
              { value: "4000000", label: "4 Mbps · balanced" },
              {
                value: "8000000",
                label: "8 Mbps · higher quality",
              },
            ].filter(
              (option) => Number(option.value) !== primarySource?.videoBitrate,
            ),
          ]}
        />
      ) : (
        <p className="small">
          48 kHz stereo. All active audio is mixed into one track. Peaks above 0
          dBFS are clipped; reduce volume to avoid distortion.
        </p>
      )}
      <p className="small muted-text">
        {kind === "image"
          ? project.clips.some(
              (c) =>
                c.kind === "image" &&
                (c.crop.x !== 0 ||
                  c.crop.y !== 0 ||
                  c.crop.width !== 1 ||
                  c.crop.height !== 1),
            )
            ? "Edited: PNG is lossless for the cropped output pixels; JPEG/WebP remain lossy even at 100% quality. Original compression quality cannot be recovered. JPEG uses a white background for transparency."
            : "Unedited: identical source copy. Edited: PNG is lossless for the output pixels; JPEG/WebP remain lossy even at 100% quality. Original compression quality cannot be recovered. JPEG uses a white background for transparency."
          : kind === "audio"
            ? "Export uses the current timeline, including every active track. Apply a selection in Edit first to extract or delete a range. WAV is uncompressed PCM; Ogg uses lossy Opus at 128 kbps when available."
            : "Matching bitrate does not guarantee lossless re-encoding. Unedited: identical source copy. Edited: 30 fps video, up to 1920 × 1080; transparency becomes black. Source resolution is never silently reduced."}
      </p>
      {kind === "video" && primarySource && (
        <p className="small muted-text">
          {primarySource.videoBitrate
            ? copyEligible
              ? "Identical source copy, with no re-encoding (lossless)."
              : "Same as video follows the source bitrate target; this does not guarantee lossless output after editing. Output bitrate may vary (VBR)."
            : "The source bitrate could not be read; the 4 Mbps target is a fallback, not the original bitrate."}
        </p>
      )}
    </>
  );
}
