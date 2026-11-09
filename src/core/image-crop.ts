import type { Crop } from "./project";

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
