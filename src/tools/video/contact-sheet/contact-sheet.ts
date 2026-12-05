import { CanvasSink } from "mediabunny";
import { canvasBlob } from "../../../media/encode-canvas";
import { withLocalVideo } from "../../../media/read-video";

const columns = 3;
const cellWidth = 240;
const imageHeight = 135;
const labelHeight = 22;

export async function createContactSheet(
  file: File,
  count: number,
  signal: AbortSignal,
) {
  return withLocalVideo(file, signal, async (video, { first, duration }) => {
    const sink = new CanvasSink(video, {
      width: cellWidth,
      height: imageHeight,
      fit: "contain",
      poolSize: 1,
    });
    const offsets = Array.from(
      { length: count },
      (_, index) => (duration * index) / count,
    );
    const output = document.createElement("canvas");
    output.width = columns * cellWidth;
    output.height = Math.ceil(count / columns) * (imageHeight + labelHeight);
    const paint = output.getContext("2d");
    if (!paint) throw new Error("The contact sheet canvas is unavailable.");
    paint.fillStyle = "#11151a";
    paint.fillRect(0, 0, output.width, output.height);
    paint.fillStyle = "#ffffff";
    paint.font = "12px monospace";
    let index = 0;
    for await (const frame of sink.canvasesAtTimestamps(
      offsets.map((offset) => first + offset),
    )) {
      signal.throwIfAborted();
      if (!frame)
        throw new Error("Could not decode one of the requested frames.");
      const x = (index % columns) * cellWidth;
      const y = Math.floor(index / columns) * (imageHeight + labelHeight);
      paint.drawImage(frame.canvas, x, y);
      paint.fillText(
        `${Math.max(0, frame.timestamp - first).toFixed(3)} s`,
        x + 8,
        y + imageHeight + 15,
      );
      index++;
    }
    if (index !== count)
      throw new Error("The decoder returned an incomplete contact sheet.");
    return await canvasBlob(output, "image/png");
  });
}
