import { readModel } from "./model-cache";
import { GTCRN } from "./gtcrn-manifest";
import source from "./gtcrn-worker.js?raw";
export interface SpeechInput {
  samples: Float32Array;
  rate: number;
  in: number;
  out: number;
}
export interface SpeechResult {
  wav: Blob;
  sourceWav: Blob;
  seconds: number;
  totalMs: number;
}
export async function denoiseSpeech(
  audio: SpeechInput,
  signal: AbortSignal,
): Promise<SpeechResult> {
  const data = await readModel(GTCRN, signal);
  signal.throwIfAborted();
  const prefix = `onmessage = async ({ data }) => {
  try {
    const begin = performance.now();
    let resolveRuntime;
    let rejectRuntime;
    const initialized = new Promise((resolve, reject) => {
      resolveRuntime = resolve;
      rejectRuntime = reject;
    });
    self.fetch = () => {
      throw Error("Network access is disabled in the inference Worker.");
    };
    var Module = {
      wasmBinary: data.wasm,
      getPreloadedPackage: () => data.model,
      onRuntimeInitialized: () => resolveRuntime(),
      onAbort: (error) => rejectRuntime(Error(error)),
    };
  `;
  const url = URL.createObjectURL(
    new Blob([prefix, data[0], "\n", data[1], "\n", source], {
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
      reject(new DOMException("GTCRN processing was canceled.", "AbortError"));
    };
    const timer = setTimeout(() => {
      clean();
      reject(Error("GTCRN exceeded 120 seconds. Try a shorter clip."));
    }, 120000);
    signal.addEventListener("abort", abort, { once: true });
    worker.onerror = (e) => {
      clean();
      reject(Error(`GTCRN worker failed: ${e.message}`));
    };
    worker.onmessage = (e) => {
      clean();
      if (e.data.error) reject(Error(e.data.error));
      else resolve(e.data);
    };
    worker.postMessage(
      {
        wasm: data[2],
        model: data[3],
        samples: audio.samples,
        rate: audio.rate,
        in: audio.in,
        out: audio.out,
      },
      [data[2], data[3], audio.samples.buffer],
    );
  });
}
