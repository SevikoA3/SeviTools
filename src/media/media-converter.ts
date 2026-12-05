export type ConversionTrack = "video" | "audio";
export type ConversionFormat = {
  id: string;
  label: string;
  extension: string;
  mime: string;
  track: ConversionTrack;
};
export type MediaProbe = {
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  videoFormats: ConversionFormat[];
  audioFormats: ConversionFormat[];
};
export type ConversionResult = { blob: Blob; size: number };
export type TrimRange = { start: number; end: number };
type WorkerMessage = {
  probe?: MediaProbe;
  result?: ConversionResult;
  progress?: number;
  error?: string;
};
function createWorker() {
  return new Worker(new URL("./media-converter.worker.ts", import.meta.url), {
    type: "module",
  });
}
export function assertConversionTracks(
  conversion: { isValid: boolean; utilizedTracks: { type: string }[] },
  track: ConversionTrack,
  hasAudio: boolean,
) {
  const includes = (type: string) =>
    conversion.utilizedTracks.some((item) => item.type === type);
  if (
    !conversion.isValid ||
    !includes(track) ||
    (track === "video" && hasAudio && !includes("audio"))
  )
    throw new Error(
      "The selected format cannot preserve the required video/audio tracks. Choose another available format.",
    );
}
export function probeMedia(file: File) {
  const worker = createWorker();
  let abort: () => void = () => {};
  const promise = new Promise<MediaProbe>((resolve, reject) => {
    abort = () =>
      reject(new DOMException("Media probe cancelled.", "AbortError"));
    worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
      const message = event.data;
      if (message.probe) {
        resolve(message.probe);
        worker.terminate();
      } else if (message.error) {
        reject(new Error(message.error));
        worker.terminate();
      }
    };
    worker.onerror = () => {
      reject(new Error("Media probe Worker failed. Try another MP4 file."));
      worker.terminate();
    };
    worker.postMessage({ mode: "probe", file });
  });
  return {
    promise,
    cancel: () => {
      worker.terminate();
      abort();
    },
  };
}
export function startMediaConversion(
  file: File,
  format: ConversionFormat,
  onProgress: (progress: number) => void,
  trim?: TrimRange,
) {
  const worker = createWorker();
  let abort: () => void = () => {};
  const promise = new Promise<ConversionResult>((resolve, reject) => {
    abort = () =>
      reject(
        new DOMException(
          "Conversion cancelled. The source is unchanged.",
          "AbortError",
        ),
      );
    worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
      const message = event.data;
      if (message.progress !== undefined) onProgress(message.progress);
      if (message.result) {
        resolve(message.result);
        worker.terminate();
      } else if (message.error) {
        reject(new Error(message.error));
        worker.terminate();
      }
    };
    worker.onerror = () => {
      reject(
        new Error("Conversion Worker failed. Try a shorter or smaller video."),
      );
      worker.terminate();
    };
    worker.postMessage({ mode: "convert", file, format, trim });
  });
  // No files are written by this worker. Termination also aborts codecs during
  // initialization, when cooperative conversion cancellation is not yet ready.
  return {
    promise,
    cancel: () => {
      worker.terminate();
      abort();
    },
  };
}
