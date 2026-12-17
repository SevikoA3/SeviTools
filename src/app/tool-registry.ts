import { lazy, type ComponentType } from "react";
import {
  Crop,
  Scissors,
  AudioLines,
  Music2,
  ArrowLeftRight,
  Minimize2,
  ScanLine,
  Scaling,
  FileSearch,
  Grid2X2,
  Palette,
  Volume2,
  VolumeX,
  type LucideIcon,
} from "lucide-react";
import type { Kind } from "../core/project";
import type { ToolPageProps } from "../tools/ToolPageProps";
import { audioTools } from "./audio-tools";
import { videoTools } from "./video-tool-registry";

export type Tool = {
  id: string;
  kind: Kind;
  label: string;
  hint: string;
  description: string;
  format: string;
  icon: LucideIcon;
  Page: ComponentType<ToolPageProps>;
};

export const projectEditors = [
  {
    id: "image",
    Page: lazy(() => import("../tools/image/editor/ImageEditorPage")),
    kind: "image" as const,
    label: "Image editor",
  },
  {
    id: "video",
    Page: lazy(() => import("../tools/video/editor/VideoEditorPage")),
    kind: "video" as const,
    label: "Video editor",
  },
  {
    id: "audio",
    Page: lazy(() => import("../tools/audio/studio/AudioStudioPage")),
    kind: "audio" as const,
    label: "Audio studio",
  },
];

export const tools = [
  {
    id: "crop-image",
    Page: lazy(() => import("../tools/image/crop/ImageCropPage")),
    kind: "image",
    label: "Crop image",
    hint: "Set a crop area in pixels or by aspect ratio",
    description: "Drag the crop or set its size and position in pixels.",
    format: "PNG / JPEG / WEBP",
    icon: Crop,
  },
  {
    id: "convert",
    Page: lazy(() => import("../tools/image/converter/ImageConverterPage")),
    kind: "image",
    label: "Image converter",
    hint: "Convert PNG, JPEG, WebP",
    description:
      "Choose an image format and set transparency or a background color.",
    format: "PNG / JPEG / WEBP",
    icon: ArrowLeftRight,
  },
  {
    id: "compress",
    Page: lazy(() => import("../tools/image/compressor/ImageCompressorPage")),
    kind: "image",
    label: "Image compressor",
    hint: "Quality, measured size and target size",
    description:
      "Measure the actual encoded size, set a target, and resize without changing the original.",
    format: "PNG / JPEG / WEBP",
    icon: Minimize2,
  },
  {
    id: "batch-convert",
    Page: lazy(
      () => import("../tools/image/batch-converter/BatchImageConverterPage"),
    ),
    kind: "image",
    label: "Batch Image Converter",
    hint: "Convert multiple images one at a time",
    description:
      "Convert a local queue to PNG, JPEG, or WebP with separate results and downloads.",
    format: "PNG / JPEG / WEBP",
    icon: ArrowLeftRight,
  },
  {
    id: "trim-video",
    Page: lazy(() => import("../tools/video/trimmer/VideoTrimmerPage")),
    kind: "video",
    label: "Trim video",
    hint: "Cut a video by start and end time",
    description: "Download the selected time range as a new video.",
    format: "CODEC CHECKED",
    icon: Scissors,
  },
  {
    id: "video-convert",
    Page: lazy(() => import("../tools/video/converter/VideoConverterPage")),
    kind: "video",
    label: "Video converter",
    hint: "Convert MP4 to supported video formats",
    description:
      "Convert a local MP4 to a video format supported by this browser.",
    format: "CODEC CHECKED · LOCAL",
    icon: ArrowLeftRight,
  },
  {
    id: "frame",
    Page: lazy(() => import("../tools/video/extract-frame/ExtractFramePage")),
    kind: "video",
    label: "Extract frame",
    hint: "Extract a frame at a timestamp",
    description: "Save a source frame at the selected timestamp.",
    format: "PNG / JPEG",
    icon: ScanLine,
  },
  {
    id: "add-audio-to-video",
    Page: lazy(() => import("../tools/video/soundtrack/VideoSoundtrackPage")),
    kind: "video",
    label: "Add audio to video",
    hint: "One video and one audio file on a timeline",
    description:
      "Preview added audio and keep or mute the video's original sound.",
    format: "MP4 / WEBM · CODEC CHECKED",
    icon: Music2,
  },
  {
    id: "remove-video-audio",
    Page: lazy(
      () => import("../tools/video/remove-audio/RemoveVideoAudioPage"),
    ),
    kind: "video",
    label: "Remove video audio",
    hint: "Remove all audio tracks and keep the picture",
    description: "Save the primary video stream without audio or re-encoding.",
    format: "MP4 / WEBM",
    icon: VolumeX,
  },
  ...videoTools,
  {
    id: "extract-audio",
    Page: lazy(() => import("../tools/video/extract-audio/ExtractAudioPage")),
    kind: "audio",
    label: "Extract audio",
    hint: "Save the audio track of an MP4",
    description:
      "Download the primary audio track of a local MP4 as a separate file.",
    format: "CODEC CHECKED · LOCAL",
    icon: AudioLines,
  },
  {
    id: "resize-image",
    Page: lazy(() => import("../tools/image/resizer/ImageResizerPage")),
    kind: "image",
    label: "Image resizer",
    hint: "Resize by pixels, percentage, or preset",
    description: "Resize by pixels or percentage and adjust the crop to fit.",
    format: "PNG OUTPUT",
    icon: Scaling,
  },
  {
    id: "jpeg-metadata",
    Page: lazy(() => import("../tools/image/jpeg-metadata/JpegMetadataPage")),
    kind: "image",
    label: "JPEG metadata inspector",
    hint: "Remove GPS EXIF and XMP",
    description: "Inspect location tags and download a cleaned JPEG.",
    format: "JPEG",
    icon: FileSearch,
  },
  {
    id: "video-contact-sheet",
    Page: lazy(() => import("../tools/video/contact-sheet/ContactSheetPage")),
    kind: "video",
    label: "Video contact sheet",
    hint: "Sample video frames into a timestamped grid",
    description:
      "See frames from across a video in a single downloadable image.",
    format: "PNG OUTPUT",
    icon: Grid2X2,
  },
  {
    id: "audio-normalize",
    Page: lazy(() => import("../tools/audio/normalizer/AudioNormalizerPage")),
    kind: "audio",
    label: "Audio peak normalizer",
    hint: "Normalize volume to a peak in dBFS",
    description:
      "Set the audio peak while preserving the balance of stereo channels.",
    format: "WAV OUTPUT",
    icon: Volume2,
  },
  {
    id: "image-palette",
    Page: lazy(() => import("../tools/image/palette/ImagePalettePage")),
    kind: "image",
    label: "Image color palette",
    hint: "Copy dominant colors as HEX",
    description: "Find and copy up to five dominant colors from an image.",
    format: "HEX",
    icon: Palette,
  },
  ...audioTools,
] satisfies Tool[];
