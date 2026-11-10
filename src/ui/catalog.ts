import type { Kind } from "../core/project";
export const tools = [
  {
    id: "image",
    kind: "image" as Kind,
    label: "Image editor",
    hint: "Resize, crop & free transform",
    description:
      "Control every pixel. Resize, crop, position, and rotate with precision.",
    format: "PNG / JPEG / WEBP",
    icon: "image",
  },
  {
    id: "convert",
    kind: "image" as Kind,
    label: "Image converter",
    hint: "Convert PNG, JPEG, WebP",
    description:
      "Choose an image format and set transparency or a background color.",
    format: "PNG / JPEG / WEBP",
    icon: "convert",
  },
  {
    id: "compress",
    kind: "image" as Kind,
    label: "Image compressor",
    hint: "Quality, measured size and target size",
    description:
      "Measure the actual encoded size, set a target, and resize without changing the original.",
    format: "PNG / JPEG / WEBP",
    icon: "compress",
  },
  {
    id: "batch-convert",
    kind: "image" as Kind,
    label: "Batch Image Converter",
    hint: "Convert multiple images one at a time",
    description:
      "Convert a local queue to PNG, JPEG, or WebP with separate results and downloads.",
    format: "PNG / JPEG / WEBP",
    icon: "convert",
  },
  {
    id: "video",
    kind: "video" as Kind,
    label: "Video editor",
    hint: "Trim, split & transform",
    description:
      "Arrange clips, adjust the composition, and edit audio on one local timeline.",
    format: "CODEC CHECKED",
    icon: "video",
  },
  {
    id: "media-convert",
    kind: "video" as Kind,
    label: "Video & audio converter",
    hint: "MP4 to video formats, extract audio",
    description:
      "Convert a local MP4 to formats this browser supports, or extract its audio for a separate file.",
    format: "CODEC CHECKED · LOCAL",
    icon: "convert",
  },
  {
    id: "frame",
    kind: "video" as Kind,
    label: "Extract frame",
    hint: "Extract a frame at a timestamp",
    description:
      "Save a moment from a video as an image at the composition resolution.",
    format: "PNG / JPEG",
    icon: "frame",
  },
  {
    id: "audio",
    kind: "audio" as Kind,
    label: "Audio studio",
    hint: "Trim, fades, and multitrack mixing",
    description:
      "Mix audio, adjust volume and fades, and keep each track editable.",
    format: "WAV / CODEC CHECKED",
    icon: "audio",
  },
];
export function routeKind(route: string): Kind {
  return tools.find((t) => t.id === route)?.kind ?? "image";
}
