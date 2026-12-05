import type { Crop } from "./project";
import { clamp } from "./project";

export type ImageSize = { width: number; height: number };
export type PixelCrop = ImageSize & { x: number; y: number };

/** Fit a requested aspect ratio inside the selected crop, centered without adding pixels. */
export function cropToAspect(
  crop: Crop,
  sourceWidth: number,
  sourceHeight: number,
  aspect: number,
): Crop {
  const width = crop.width * sourceWidth;
  const height = crop.height * sourceHeight;
  if (
    !Number.isFinite(aspect) ||
    aspect <= 0 ||
    !Number.isFinite(sourceWidth) ||
    !Number.isFinite(sourceHeight) ||
    sourceWidth <= 0 ||
    sourceHeight <= 0
  )
    return crop;
  const nextWidth = Math.min(width, height * aspect);
  const nextHeight = nextWidth / aspect;
  return {
    x: crop.x + (crop.width - nextWidth / sourceWidth) / 2,
    y: crop.y + (crop.height - nextHeight / sourceHeight) / 2,
    width: nextWidth / sourceWidth,
    height: nextHeight / sourceHeight,
  };
}

export function centerPixelCrop(source: ImageSize, aspect: number): PixelCrop {
  const normalized = cropToAspect(
    { x: 0, y: 0, width: 1, height: 1 },
    source.width,
    source.height,
    aspect,
  );
  const width = Math.max(1, Math.round(normalized.width * source.width));
  const height = Math.max(1, Math.round(normalized.height * source.height));
  return {
    x: Math.floor((source.width - width) / 2),
    y: Math.floor((source.height - height) / 2),
    width,
    height,
  };
}

export function movePixelCrop(
  crop: PixelCrop,
  source: ImageSize,
  x: number,
  y: number,
): PixelCrop {
  return {
    ...crop,
    x: clamp(Math.round(x), 0, source.width - crop.width),
    y: clamp(Math.round(y), 0, source.height - crop.height),
  };
}

export function resizePixelCrop(
  wanted: ImageSize,
  limit: ImageSize,
  aspect?: number,
): ImageSize {
  const width = Math.max(
    1,
    Math.round(
      Math.min(
        wanted.width,
        limit.width,
        aspect ? limit.height * aspect : limit.width,
      ),
    ),
  );
  return {
    width,
    height: clamp(
      Math.round(aspect ? width / aspect : wanted.height),
      1,
      limit.height,
    ),
  };
}
