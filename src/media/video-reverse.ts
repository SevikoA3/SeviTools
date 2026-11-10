import type { PCM } from "../core/project";
export type ReverseRequest = {
  file: File;
  start: number;
  end: number;
  pcm?: PCM;
};
export function startVideoReverse(
  request: ReverseRequest,
  onProgress: (progress: number) => void,
) {
  const worker = new Worker(
    new URL("./video-reverse.worker.ts", import.meta.url),
    { type: "module" },
  );
  let abort: () => void = () => {};
  const promise = new Promise<Blob>((resolve, reject) => {
    abort = () =>
      reject(
        new DOMException(
          "Reverse cancelled. The source and clips are unchanged.",
          "AbortError",
        ),
      );
    worker.onmessage = (
      event: MessageEvent<{ blob?: Blob; progress?: number; error?: string }>,
    ) => {
      const m = event.data;
      if (m.progress !== undefined) onProgress(m.progress);
      if (m.blob) {
        resolve(m.blob);
        worker.terminate();
      } else if (m.error) {
        reject(Error(m.error));
        worker.terminate();
      }
    };
    worker.onerror = () => {
      reject(Error("Reverse Worker failed. Try a shorter or smaller video."));
      worker.terminate();
    };
    worker.postMessage(request);
  });
  return {
    promise,
    cancel: () => {
      worker.terminate();
      abort();
    },
  };
}
