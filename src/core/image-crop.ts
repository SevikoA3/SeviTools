import type { Crop } from "./project";
import { clamp } from "./project";

export type ImageSize = { width: number; height: number };
export type PixelCrop = ImageSize & { x: number; y: number };

export function rotationCoverScale(source: ImageSize, degrees: number) {
  const radians = ((degrees % 360) * Math.PI) / 180;
  const cosine = Math.abs(Math.cos(radians));
  const sine = Math.abs(Math.sin(radians));
  return Math.max(
    1,
    (cosine * source.width + sine * source.height) / source.width,
    (sine * source.width + cosine * source.height) / source.height,
  );
}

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

export type PixelCropHandle = { horizontal: -1 | 0 | 1; vertical: -1 | 0 | 1 };

export function resizePixelCropFromHandle(
  crop: PixelCrop,
  source: ImageSize,
  handle: PixelCropHandle,
  dx: number,
  dy: number,
  aspect?: number,
): PixelCrop {
  const { horizontal, vertical } = handle;
  const left = horizontal < 0;
  const top = vertical < 0;
  const anchorX = left ? crop.x + crop.width : crop.x;
  const anchorY = top ? crop.y + crop.height : crop.y;
  const centerX = crop.x + crop.width / 2;
  const centerY = crop.y + crop.height / 2;
  const widthLimit =
    horizontal === 0
      ? aspect
        ? Math.min(centerX, source.width - centerX) * 2
        : crop.width
      : left
        ? anchorX
        : source.width - anchorX;
  const heightLimit =
    vertical === 0
      ? aspect
        ? Math.min(centerY, source.height - centerY) * 2
        : crop.height
      : top
        ? anchorY
        : source.height - anchorY;
  let width = horizontal === 0 ? crop.width : crop.width + dx * horizontal;
  let height = vertical === 0 ? crop.height : crop.height + dy * vertical;

  if (aspect) {
    if (horizontal === 0) width = height * aspect;
    else if (vertical === 0) height = width / aspect;
    else if (Math.abs(dy * aspect) > Math.abs(dx)) width = height * aspect;
    else height = width / aspect;
  }

  const size = resizePixelCrop(
    { width, height },
    { width: widthLimit, height: heightLimit },
    aspect,
  );
  const x =
    horizontal === 0
      ? Math.round(centerX - size.width / 2)
      : left
        ? anchorX - size.width
        : anchorX;
  const y =
    vertical === 0
      ? Math.round(centerY - size.height / 2)
      : top
        ? anchorY - size.height
        : anchorY;

  return {
    ...size,
    x: clamp(x, 0, source.width - size.width),
    y: clamp(y, 0, source.height - size.height),
  };
}
