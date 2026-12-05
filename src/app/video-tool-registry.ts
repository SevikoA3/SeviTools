import { lazy, type ComponentType } from "react";
import {
  Combine,
  Crop,
  Eraser,
  Film,
  FileSearch,
  FlipHorizontal,
  Gauge,
  Minimize2,
  RotateCw,
  Scaling,
  Scissors,
} from "lucide-react";
import type { Tool } from "./tool-registry";
import type { ToolPageProps } from "../tools/ToolPageProps";

type VideoPages = typeof import("../tools/video/VideoToolPages");
const page = (select: (pages: VideoPages) => ComponentType<ToolPageProps>) =>
  lazy(() =>
    import("../tools/video/VideoToolPages").then((pages) => ({
      default: select(pages),
    })),
  );

export const videoTools = [
  {
    id: "video-compress",
    Page: page((pages) => pages.VideoCompressorPage),
    kind: "video",
    label: "Video compressor",
    hint: "Target output size with a 48 MiB cap",
    description:
      "Encode a smaller local video using the codecs supported in this browser.",
    format: "MP4 / WEBM · CODEC CHECKED",
    icon: Minimize2,
  },
  {
    id: "video-resize",
    Page: page((pages) => pages.VideoResizerPage),
    kind: "video",
    label: "Video resizer",
    hint: "Set maximum width and height in pixels",
    description: "Resize a video while preserving its aspect ratio.",
    format: "MP4 / WEBM · CODEC CHECKED",
    icon: Scaling,
  },
  {
    id: "video-crop",
    Page: page((pages) => pages.VideoCropPage),
    kind: "video",
    label: "Crop video",
    hint: "Crop in pixels or use a ratio preset",
    description:
      "Set the crop rectangle in source pixels and choose a common aspect ratio.",
    format: "MP4 / WEBM · CODEC CHECKED",
    icon: Crop,
  },
  {
    id: "video-rotate",
    Page: page((pages) => pages.VideoRotatePage),
    kind: "video",
    label: "Rotate video",
    hint: "Rotate clockwise by 90°, 180°, or 270°",
    description: "Rotate and re-encode a local video.",
    format: "MP4 / WEBM · CODEC CHECKED",
    icon: RotateCw,
  },
  {
    id: "video-flip",
    Page: page((pages) => pages.VideoFlipPage),
    kind: "video",
    label: "Flip video",
    hint: "Flip horizontally or vertically",
    description:
      "Choose the horizontal or vertical axis for a mirrored output.",
    format: "MP4 / WEBM · CODEC CHECKED",
    icon: FlipHorizontal,
  },
  {
    id: "video-split",
    Page: page((pages) => pages.VideoSplitPage),
    kind: "video",
    label: "Split video",
    hint: "Create sequential parts by duration",
    description: "Split a video into numbered files at a chosen interval.",
    format: "MP4 / WEBM · CODEC CHECKED",
    icon: Scissors,
  },
  {
    id: "video-merge",
    Page: page((pages) => pages.VideoMergePage),
    kind: "video",
    label: "Merge videos",
    hint: "Join multiple local videos in order",
    description: "Join two or more videos into one locally encoded file.",
    format: "MP4 / WEBM · CODEC CHECKED",
    icon: Combine,
  },
  {
    id: "video-gif",
    Page: page((pages) => pages.VideoGifPage),
    kind: "video",
    label: "Video to GIF",
    hint: "Create a short animated GIF",
    description: "Export up to five seconds from the start of a local video.",
    format: "GIF",
    icon: Film,
  },
  {
    id: "video-metadata",
    Page: page((pages) => pages.VideoMetadataPage),
    kind: "video",
    label: "Video metadata inspector",
    hint: "Inspect codecs, dimensions, duration and tags",
    description:
      "Read technical video properties and descriptive metadata locally.",
    format: "LOCAL",
    icon: FileSearch,
  },
  {
    id: "video-remove-metadata",
    Page: page((pages) => pages.VideoMetadataRemovalPage),
    kind: "video",
    label: "Remove video metadata",
    hint: "Re-encode without descriptive tags",
    description:
      "Remove descriptive metadata while retaining picture and audio where supported.",
    format: "MP4 / WEBM · CODEC CHECKED",
    icon: Eraser,
  },
  {
    id: "video-speed",
    Page: page((pages) => pages.VideoSpeedPage),
    kind: "video",
    label: "Change video speed",
    hint: "Set playback speed from 0.5× to 2×",
    description:
      "Change video and audio playback speed. Audio pitch follows the speed.",
    format: "MP4 / WEBM · CODEC CHECKED",
    icon: Gauge,
  },
] satisfies Tool[];
