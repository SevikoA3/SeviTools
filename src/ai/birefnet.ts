import { readModel } from "./model-cache";
import { BIREFNET } from "./birefnet-manifest";
import type { SelfieResult } from "./selfie";
import source from "./birefnet-worker.js?raw";
export async function segmentBackground(
  image: Blob,
  signal: AbortSignal,
): Promise<SelfieResult> {
  const data = await readModel(BIREFNET, signal);
  signal.throwIfAborted();
  // Import only checksum-verified cached code, never a network module in inference.
  const runtimeURL = URL.createObjectURL(
    new Blob([data[0]], { type: "text/javascript" }),
  );
  const url = URL.createObjectURL(
    new Blob(
      [`import * as ort from ${JSON.stringify(runtimeURL)};\n`, source],
      {
        type: "text/javascript",
      },
    ),
  );
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(url, { type: "module" });
    } catch (e) {
      URL.revokeObjectURL(url);
      URL.revokeObjectURL(runtimeURL);
      reject(e);
      return;
    }
    const clean = () => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      URL.revokeObjectURL(runtimeURL);
      signal.removeEventListener("abort", abort);
    };
    const abort = () => {
      clean();
      reject(
        new DOMException("BiRefNet processing was canceled.", "AbortError"),
      );
    };
    const timer = setTimeout(() => {
      clean();
      reject(
        Error(
          "BiRefNet exceeded 120 seconds. This device may not have enough processing capacity.",
        ),
      );
    }, 120000);
    signal.addEventListener("abort", abort, { once: true });
    worker.onerror = (e) => {
      clean();
      reject(Error(`BiRefNet worker failed: ${e.message}`));
    };
    worker.onmessage = (e) => {
      clean();
      if (e.data.error) reject(Error(e.data.error));
      else resolve(e.data);
    };
    worker.postMessage({ wasm: data[1], model: data[2], image }, [
      data[1],
      data[2],
    ]);
  });
}
