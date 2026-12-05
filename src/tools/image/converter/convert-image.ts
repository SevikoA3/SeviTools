import type { ImageFormat } from "../../../media/image-compression";
import { encodeImage } from "../encode-image";
import { readImage } from "../image-source";

export async function inspectImage(file: File) {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const frame = new TextDecoder().decode(header);
  const format =
    header[0] === 0x89 && frame.slice(1, 4) === "PNG"
      ? "image/png"
      : header[0] === 0xff && header[1] === 0xd8
        ? "image/jpeg"
        : frame.startsWith("RIFF") && frame.slice(8) === "WEBP"
          ? "image/webp"
          : undefined;
  if (!format) throw new Error("Choose a readable PNG, JPEG, or WebP image.");
  const image = await readImage(file);
  const { width, height } = image;
  image.close();
  return { width, height, format: format as ImageFormat };
}

export async function convertImage(
  file: File,
  sourceFormat: ImageFormat,
  format: ImageFormat,
  quality: number,
  background: string | undefined,
  signal: AbortSignal,
) {
  if (
    format === sourceFormat &&
    !background &&
    (format === "image/png" || quality === 1)
  )
    return file;
  return encodeImage(file, { format, quality, background }, signal);
}
