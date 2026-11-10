import { sourceTime, clipTrack, type Project, type Clip } from "./project";
export type Context2D =
  CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type DrawableSample = {
  draw(
    ctx: Context2D,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ): void;
};
export function clearComposition(ctx: Context2D, p: Project) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  if (p.background !== "transparent") {
    ctx.fillStyle = p.background;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
  ctx.scale(ctx.canvas.width / p.width, ctx.canvas.height / p.height);
}
export function drawClip(
  ctx: Context2D,
  source: CanvasImageSource | DrawableSample,
  sourceWidth: number,
  sourceHeight: number,
  c: Clip,
) {
  const t = c.transform,
    crop = c.crop;
  ctx.save();
  ctx.translate(t.x + t.width / 2, t.y + t.height / 2);
  ctx.rotate((t.rotation * Math.PI) / 180);
  ctx.scale(c.flipX ? -1 : 1, c.flipY ? -1 : 1);
  const adjustments = c.adjustments;
  if (adjustments) {
    const brightness = Math.max(0, adjustments.brightness ?? 0) / 100;
    const contrast = 1 + (adjustments.contrast ?? 0) / 100;
    const saturation = 1 + (adjustments.saturation ?? 0) / 100;
    const grayscale = Math.max(0, adjustments.grayscale ?? 0) / 100;
    ctx.filter = `brightness(${brightness}) contrast(${contrast}) saturate(${saturation}) grayscale(${grayscale})`;
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const region = [
    crop.x * sourceWidth,
    crop.y * sourceHeight,
    crop.width * sourceWidth,
    crop.height * sourceHeight,
    -t.width / 2,
    -t.height / 2,
    t.width,
    t.height,
  ] as const;
  if ("draw" in source) source.draw(ctx, ...region);
  else ctx.drawImage(source, ...region);
  ctx.filter = "none";
  ctx.restore();
}
export const visualClips = (p: Project, time: number) =>
  p.clips
    .filter(
      (c) =>
        c.kind !== "audio" &&
        !p.tracks?.some(
          (t) => t.kind === "video" && t.number === clipTrack(c) && t.muted,
        ) &&
        (p.kind === "image" || sourceTime(c, time) !== null),
    )
    .sort((a, b) => clipTrack(a) - clipTrack(b));
