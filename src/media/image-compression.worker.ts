import type {
  CompressionSettings,
  CompressionResult,
} from "./image-compression";
import { rotationCoverScale } from "../core/image-crop";
import { LIMITS } from "./limits";

self.onmessage = async (
  event: MessageEvent<{ file: File; settings: CompressionSettings }>,
) => {
  let image: ImageBitmap | undefined;
  let canvas: OffscreenCanvas | undefined;
  try {
    const { file, settings: s } = event.data;
    if (file.size > LIMITS.fileBytes)
      throw new Error("The local file limit is 256 MiB.");
    if (!["image/png", "image/jpeg", "image/webp"].includes(s.format))
      throw new Error("Choose PNG, JPEG, or WebP explicitly.");
    if (
      !Number.isFinite(s.quality) ||
      s.quality < 0.1 ||
      s.quality > 1 ||
      (s.rotation !== undefined &&
        (!Number.isFinite(s.rotation) ||
          s.rotation < -180 ||
          s.rotation > 180)) ||
      (s.targetBytes !== undefined &&
        (!Number.isFinite(s.targetBytes) || s.targetBytes <= 0))
    )
      throw new Error("Choose a valid quality and positive target size.");
    image = await createImageBitmap(file);
    if (image.width * image.height > LIMITS.imagePixels)
      throw new Error("Image exceeds the 16-megapixel limit.");
    const crop = s.crop ?? {
      x: 0,
      y: 0,
      width: image.width,
      height: image.height,
    };
    if (
      ![crop.x, crop.y, crop.width, crop.height].every(Number.isInteger) ||
      crop.x < 0 ||
      crop.y < 0 ||
      crop.width < 1 ||
      crop.height < 1 ||
      crop.x + crop.width > image.width ||
      crop.y + crop.height > image.height
    )
      throw new Error("The crop must fit inside the image.");
    const width = s.width ?? crop.width;
    const height = s.height ?? crop.height;
    if (
      ![width, height].every(
        (n) => Number.isInteger(n) && n >= 1 && n <= 8192,
      ) ||
      width * height > LIMITS.imagePixels
    )
      throw new Error(
        "Output must be within 16 megapixels and 8192 pixels per side.",
      );
    canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Local image rendering is unavailable.");
    if (s.background || s.format === "image/jpeg") {
      ctx.fillStyle = s.background ?? "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }
    const scale = Math.min(width / crop.width, height / crop.height);
    const drawWidth =
      s.fit === "contain" ? Math.max(1, Math.round(crop.width * scale)) : width;
    const drawHeight =
      s.fit === "contain"
        ? Math.max(1, Math.round(crop.height * scale))
        : height;
    const destinationX = Math.floor((width - drawWidth) / 2);
    const destinationY = Math.floor((height - drawHeight) / 2);
    const scaleX = drawWidth / crop.width;
    const scaleY = drawHeight / crop.height;
    ctx.save();
    ctx.translate(destinationX, destinationY);
    ctx.scale(scaleX, scaleY);
    ctx.translate(-crop.x, -crop.y);
    ctx.beginPath();
    ctx.rect(0, 0, image.width, image.height);
    ctx.clip();
    if (s.rotation) {
      ctx.translate(image.width / 2, image.height / 2);
      ctx.rotate((s.rotation * Math.PI) / 180);
      const rotationScale = rotationCoverScale(image, s.rotation);
      ctx.scale(rotationScale, rotationScale);
      ctx.translate(-image.width / 2, -image.height / 2);
    }
    ctx.drawImage(image, 0, 0);
    ctx.restore();
    image.close();
    image = undefined;
    const encode = async (quality: number): Promise<CompressionResult> => {
      const blob = await canvas!.convertToBlob({ type: s.format, quality });
      if (blob.type !== s.format)
        throw new Error(
          `Encoder ${s.format} is unavailable. Choose another format explicitly.`,
        );
      return {
        blob,
        quality,
        targetMet:
          s.targetBytes === undefined ? undefined : blob.size <= s.targetBytes,
      };
    };
    let result: CompressionResult;
    if (s.targetBytes === undefined || s.format === "image/png") {
      result = await encode(s.quality);
    } else {
      result = await encode(1);
      if (!result.targetMet) {
        result = await encode(0.1);
        if (result.targetMet) {
          let low = 10,
            high = 99;
          while (low < high) {
            const mid = Math.ceil((low + high) / 2);
            const candidate = await encode(mid / 100);
            if (candidate.targetMet) {
              low = mid;
              result = candidate;
            } else high = mid - 1;
          }
        }
      }
    }
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : "Image encoding failed.",
    });
  } finally {
    image?.close();
    if (canvas) {
      canvas.width = 1;
      canvas.height = 1;
    }
  }
};
