export type VideoToolMode =
  | "compress"
  | "resize"
  | "crop"
  | "rotate"
  | "flip"
  | "split"
  | "merge"
  | "gif"
  | "remove-metadata"
  | "speed";

export type VideoToolPageMode = VideoToolMode | "inspect";

export type VideoToolOptions = {
  width?: number;
  height?: number;
  targetMiB?: number;
  crop?: { x: number; y: number; width: number; height: number };
  rotation?: 0 | 90 | 180 | 270;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  partDuration?: number;
  gifDuration?: number;
  speed?: number;
};

export type VideoInfo = {
  name: string;
  type: string;
  duration: number;
  width: number;
  height: number;
  videoCodec: string;
  audioCodec: string;
  tracks: number;
  tags: { name: string; value: string }[];
};

export type VideoToolResult = {
  outputs: { name: string; blob: Blob }[];
  sourceBytes: number;
  targetMiB?: number;
};

type WorkerResponse = {
  info?: VideoInfo;
  result?: VideoToolResult;
  error?: string;
};

function request<T>(
  message:
    | { mode: "inspect"; file: File }
    | {
        mode: "process";
        files: File[];
        operation: VideoToolMode;
        options: VideoToolOptions;
      },
  signal: AbortSignal,
): Promise<T> {
  signal.throwIfAborted();
  const worker = new Worker(
    new URL("./video-tools.worker.ts", import.meta.url),
    {
      type: "module",
    },
  );

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      signal.removeEventListener("abort", abort);
      worker.terminate();
    };
    const abort = () => {
      cleanup();
      reject(new DOMException("Video processing cancelled.", "AbortError"));
    };

    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) {
      abort();
      return;
    }
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      cleanup();
      if (event.data.error) reject(new Error(event.data.error));
      else resolve((event.data.info ?? event.data.result) as T);
    };
    worker.onerror = (event) => {
      cleanup();
      reject(
        new Error(
          event.message ||
            "The video processing Worker failed. Try a shorter video.",
        ),
      );
    };
    try {
      worker.postMessage(message);
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}

export function inspectVideo(file: File, signal: AbortSignal) {
  return request<VideoInfo>({ mode: "inspect", file }, signal);
}

export function runVideoTool(
  files: File[],
  operation: VideoToolMode,
  options: VideoToolOptions,
  signal: AbortSignal,
) {
  return request<VideoToolResult>(
    { mode: "process", files, operation, options },
    signal,
  );
}
