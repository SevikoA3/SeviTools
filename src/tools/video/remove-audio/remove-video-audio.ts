import {
  BlobSource,
  BufferTarget,
  EncodedPacketSink,
  EncodedVideoPacketSource,
  Input,
  MP4,
  Mp4OutputFormat,
  Output,
  WEBM,
  WebMOutputFormat,
} from "mediabunny";
import { LIMITS } from "../../../media/limits";

function openVideoInput(file: File) {
  return new Input({
    formats: [MP4, WEBM],
    source: new BlobSource(file),
  });
}

export async function videoHasAudio(file: File, signal: AbortSignal) {
  const input = openVideoInput(file);
  const abort = () => input.dispose();
  signal.addEventListener("abort", abort, { once: true });
  try {
    signal.throwIfAborted();
    if (!(await input.getPrimaryVideoTrack()))
      throw new Error("Choose an MP4 or WebM with a video track.");
    const tracks = await input.getAudioTracks();
    signal.throwIfAborted();
    return tracks.length > 0;
  } finally {
    signal.removeEventListener("abort", abort);
    input.dispose();
  }
}

export async function removeVideoAudio(file: File, signal: AbortSignal) {
  const input = openVideoInput(file);
  const abort = () => input.dispose();
  signal.addEventListener("abort", abort, { once: true });
  let output: Output | undefined;
  try {
    signal.throwIfAborted();
    const inputFormat = await input.getFormat();
    const video = await input.getPrimaryVideoTrack();
    const codec = await video?.getCodec();
    const extension = inputFormat === MP4 ? "mp4" : "webm";
    const format =
      extension === "mp4"
        ? new Mp4OutputFormat({ fastStart: "fragmented" })
        : new WebMOutputFormat();
    if (!video || !codec || !format.getSupportedVideoCodecs().includes(codec))
      throw new Error("Choose an MP4 or WebM with a supported video track.");
    const start = await video.getFirstTimestamp();
    const seconds = (await video.computeDuration()) - start;
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > LIMITS.seconds)
      throw new Error("Choose a video up to 180 seconds long.");
    const decoderConfig = await video.getDecoderConfig();
    if (!decoderConfig)
      throw new Error("Could not read the source video codec configuration.");

    const target = new BufferTarget();
    target.on("write", ({ end }) => {
      if (end > 48 * 1024 * 1024)
        throw new Error("The video output exceeds 48 MiB.");
    });
    output = new Output({ format, target });
    const source = new EncodedVideoPacketSource(codec);
    output.addVideoTrack(source, {
      decoderConfig,
      transformationMatrix: await video.getTransformationMatrix(),
    });
    await output.start();
    for await (const packet of new EncodedPacketSink(video).packets()) {
      signal.throwIfAborted();
      await source.add(packet.clone({ timestamp: packet.timestamp - start }));
    }
    signal.throwIfAborted();
    await output.finalize();
    if (!target.buffer) throw new Error("The video could not be saved.");
    return {
      blob: new Blob([target.buffer], { type: format.mimeType }),
      name: `${file.name.replace(/\.[^.]+$/, "")}-no-audio.${extension}`,
    };
  } finally {
    signal.removeEventListener("abort", abort);
    input.dispose();
    if (output && output.state !== "finalized")
      await output.cancel().catch(() => {});
  }
}
