import { CanvasSink } from "mediabunny";
import { withLocalVideo } from "../../../media/read-video";

export const readVideoRange = (file: File, signal: AbortSignal) =>
  withLocalVideo(file, signal, async (_, range) => range);

export async function extractFrame(
  file: File,
  timestamp: number,
  format: string,
  signal: AbortSignal,
) {
  return withLocalVideo(file, signal, async (video, { first, duration }) => {
    const sink = new CanvasSink(video, { poolSize: 1 });
    const frame = await sink.getCanvas(first + Math.min(timestamp, duration));
    if (!frame) throw new Error("No video frame was found at this timestamp.");
    signal.throwIfAborted();
    const canvas = new OffscreenCanvas(frame.canvas.width, frame.canvas.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The frame canvas is unavailable.");
    if (format === "image/jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(frame.canvas, 0, 0);
    const blob = await canvas.convertToBlob({ type: format, quality: 1 });
    if (blob.type !== format)
      throw new Error("This browser cannot encode the selected frame format.");
    return blob;
  });
}
