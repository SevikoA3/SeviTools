import { readImage } from "../image-source";

export async function imagePalette(file: File, signal: AbortSignal) {
  const image = await readImage(file);
  try {
    signal.throwIfAborted();
    const scale = Math.min(1, 96 / Math.max(image.width, image.height));
    const canvas = new OffscreenCanvas(
      Math.max(1, Math.round(image.width * scale)),
      Math.max(1, Math.round(image.height * scale)),
    );
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The palette canvas is unavailable.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const groups = new Map<
      number,
      { red: number; green: number; blue: number; weight: number }
    >();
    for (let pixel = 0; pixel < data.length; pixel += 4) {
      const [red, green, blue, alpha] = data.subarray(pixel, pixel + 4);
      if (alpha === 0) continue;
      const key = ((red >> 4) << 8) | ((green >> 4) << 4) | (blue >> 4);
      const group = groups.get(key) ?? { red: 0, green: 0, blue: 0, weight: 0 };
      group.red += red * alpha;
      group.green += green * alpha;
      group.blue += blue * alpha;
      group.weight += alpha;
      groups.set(key, group);
    }
    return [...groups.values()]
      .sort((left, right) => right.weight - left.weight)
      .slice(0, 5)
      .map(
        ({ red, green, blue, weight }) =>
          "#" +
          [red, green, blue]
            .map((sum) =>
              Math.round(sum / weight)
                .toString(16)
                .padStart(2, "0"),
            )
            .join("")
            .toUpperCase(),
      );
  } finally {
    image.close();
  }
}
