export type VideoCrop = { x: number; y: number; width: number; height: number };
export type VideoRange = { start: number; end: number };

export function clampVideoCrop(
  crop: VideoCrop,
  sourceWidth: number,
  sourceHeight: number,
): VideoCrop {
  if (
    ![crop.x, crop.y, crop.width, crop.height, sourceWidth, sourceHeight].every(
      Number.isFinite,
    ) ||
    sourceWidth < 2 ||
    sourceHeight < 2 ||
    crop.width <= 0 ||
    crop.height <= 0
  )
    throw new Error("Choose a crop area at least 2 pixels wide and high.");

  const x = Math.max(0, Math.min(sourceWidth - 2, Math.round(crop.x)));
  const y = Math.max(0, Math.min(sourceHeight - 2, Math.round(crop.y)));
  const width = Math.max(2, Math.min(sourceWidth - x, Math.round(crop.width)));
  const height = Math.max(
    2,
    Math.min(sourceHeight - y, Math.round(crop.height)),
  );
  return { x, y, width, height };
}

export function fitVideoDimensions(
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
) {
  if (
    ![sourceWidth, sourceHeight, targetWidth, targetHeight].every(
      Number.isFinite,
    ) ||
    sourceWidth < 2 ||
    sourceHeight < 2 ||
    targetWidth < 2 ||
    targetHeight < 2
  )
    throw new Error("Video dimensions must be at least 2 pixels.");

  const scale = Math.min(
    targetWidth / sourceWidth,
    targetHeight / sourceHeight,
  );
  return {
    width: Math.max(2, Math.floor((sourceWidth * scale) / 2) * 2),
    height: Math.max(2, Math.floor((sourceHeight * scale) / 2) * 2),
  };
}

export function splitVideoRanges(
  duration: number,
  partDuration: number,
): VideoRange[] {
  if (
    !Number.isFinite(duration) ||
    !Number.isFinite(partDuration) ||
    duration <= 0 ||
    duration > 180 ||
    partDuration <= 0
  )
    throw new Error(
      "Choose a valid split duration for a video up to 180 seconds.",
    );

  const ranges: VideoRange[] = [];
  for (let start = 0; start < duration; start += partDuration) {
    ranges.push({ start, end: Math.min(duration, start + partDuration) });
    if (ranges.length > 12)
      throw new Error("A video can be split into at most 12 parts at a time.");
  }
  return ranges;
}
