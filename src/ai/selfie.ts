import { readModel } from "./model-cache";
import { SELFIE } from "./selfie-manifest";
import source from "./selfie-worker.js?raw";
export interface SelfieResult {
  png: Blob;
  width: number;
  height: number;
  loadMs: number;
  totalMs: number;
}
export async function segmentPerson(
  image: Blob,
  signal: AbortSignal,
): Promise<SelfieResult> {
  const data = await readModel(SELFIE, signal);
  signal.throwIfAborted();
  const url = URL.createObjectURL(
    new Blob(["var exports={};\n", data[0], "\n", data[1], "\n", source], {
      type: "text/javascript",
    }),
  );
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(url);
    } catch (e) {
      URL.revokeObjectURL(url);
      reject(e);
      return;
    }
    const clean = () => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      signal.removeEventListener("abort", abort);
    };
    const abort = () => {
      clean();
      reject(
        new DOMException(
          "SelfieSegmenter processing was canceled.",
          "AbortError",
        ),
      );
    };
    const timer = setTimeout(() => {
      clean();
      reject(
        Error("SelfieSegmenter exceeded 120 seconds. Try a smaller image."),
      );
    }, 120000);
    signal.addEventListener("abort", abort, { once: true });
    worker.onmessage = (e) => {
      clean();
      if (e.data.error) reject(Error(e.data.error));
      else resolve(e.data);
    };
    worker.onerror = (e) => {
      clean();
      reject(Error(`SelfieSegmenter worker failed: ${e.message}`));
    };
    worker.postMessage(
      { loader: data[1], wasm: data[2], model: data[3], image },
      [data[1], data[2], data[3]],
    );
  });
}
