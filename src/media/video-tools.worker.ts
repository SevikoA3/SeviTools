/// <reference lib="webworker" />
import { inspectVideoFile } from "./video-tool-inspector";
import { processVideoTool } from "./video-tool-processing";
import type { VideoToolMode, VideoToolOptions } from "./video-tools";

type Request =
  | { mode: "inspect"; file: File }
  | {
      mode: "process";
      files: File[];
      operation: VideoToolMode;
      options: VideoToolOptions;
    };

self.onmessage = async (event: MessageEvent<Request>) => {
  try {
    if (event.data.mode === "inspect") {
      self.postMessage({ info: await inspectVideoFile(event.data.file) });
    } else {
      self.postMessage({
        result: await processVideoTool(
          event.data.files,
          event.data.operation,
          event.data.options,
        ),
      });
    }
  } catch (error) {
    self.postMessage({
      error:
        error instanceof Error ? error.message : "Video processing failed.",
    });
  } finally {
    self.close();
  }
};
