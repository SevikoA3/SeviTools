import { LIMITS } from "../../media/limits";

export async function readImage(file: File) {
  const image = await createImageBitmap(file).catch((cause: unknown) => {
    throw new Error("Could not read this image.", { cause });
  });
  if (image.width * image.height > LIMITS.imagePixels) {
    image.close();
    throw new Error("Images are limited to 16 megapixels.");
  }
  return image;
}

export async function readImageSize(file: File) {
  const image = await readImage(file);
  const size = { width: image.width, height: image.height };
  image.close();
  return size;
}
