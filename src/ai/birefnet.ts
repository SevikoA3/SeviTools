import { readModel } from "./model-cache";
import { BIREFNET } from "./birefnet-manifest";
import type { SelfieResult } from "./selfie";
import source from "./birefnet-worker.js?raw";

const WORKER_TIMEOUT_MS = 120_000;
const SESSION_IDLE_MS = 60_000;

type WorkerSession = {
  worker: Worker;
  url: string;
  runtimeURL: string;
};

type WorkerResponse = {
  ready?: boolean;
  error?: string;
  png?: Blob;
  width?: number;
  height?: number;
  loadMs?: number;
  totalMs?: number;
};

function disposeWorkerSession(session: WorkerSession) {
  session.worker.onmessage = null;
  session.worker.onerror = null;
  session.worker.terminate();
  URL.revokeObjectURL(session.url);
  URL.revokeObjectURL(session.runtimeURL);
}

function waitForWorkerMessage<T>(
  session: WorkerSession,
  signal: AbortSignal,
  send: () => void,
  select: (data: WorkerResponse) => T | undefined,
  timeoutMessage: string,
) {
  return new Promise<T>((resolve, reject) => {
    const finish = (complete: () => void) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      session.worker.onmessage = null;
      session.worker.onerror = null;
      complete();
    };
    const abort = () =>
      finish(() =>
        reject(
          new DOMException("BiRefNet processing was canceled.", "AbortError"),
        ),
      );
    const timer = setTimeout(
      () => finish(() => reject(Error(timeoutMessage))),
      WORKER_TIMEOUT_MS,
    );
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) {
      abort();
      return;
    }
    session.worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
      if (data.error) {
        finish(() => reject(Error(data.error)));
        return;
      }
      const result = select(data);
      if (result !== undefined) finish(() => resolve(result));
    };
    session.worker.onerror = (event) =>
      finish(() =>
        reject(
          Error("BiRefNet worker failed: " + (event.message || "unknown error")),
        ),
      );
    try {
      send();
    } catch (error) {
      finish(() => reject(error));
    }
  });
}

async function createWorkerSession(signal: AbortSignal) {
  const data = await readModel(BIREFNET, signal);
  signal.throwIfAborted();
  const runtimeURL = URL.createObjectURL(
    new Blob([data[0]], { type: "text/javascript" }),
  );
  let url: string | undefined;
  let worker: Worker;
  try {
    url = URL.createObjectURL(
      new Blob(
        ["import * as ort from " + JSON.stringify(runtimeURL) + ";\n", source],
        { type: "text/javascript" },
      ),
    );
    worker = new Worker(url, { type: "module" });
  } catch (error) {
    if (url) URL.revokeObjectURL(url);
    URL.revokeObjectURL(runtimeURL);
    throw error;
  }

  const session = { worker, url, runtimeURL };
  try {
    await waitForWorkerMessage(
      session,
      signal,
      () =>
        worker.postMessage(
          { type: "init", wasm: data[1], model: data[2] },
          [data[1], data[2]],
        ),
      (message) => (message.ready ? true : undefined),
      "BiRefNet model initialization exceeded 120 seconds.",
    );
    return session;
  } catch (error) {
    disposeWorkerSession(session);
    throw error;
  }
}

export function createBirefnetRunner() {
  let session: WorkerSession | undefined;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let queue = Promise.resolve();

  const dispose = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = undefined;
    if (!session) return;
    const current = session;
    session = undefined;
    disposeWorkerSession(current);
  };

  const runQueued = async (image: Blob, signal: AbortSignal) => {
    signal.throwIfAborted();
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = undefined;
    const started = performance.now();
    try {
      session ??= await createWorkerSession(signal);
      signal.throwIfAborted();
      const result = await waitForWorkerMessage(
        session,
        signal,
        () => session?.worker.postMessage({ type: "process", image }),
        (message) => (message.png ? (message as SelfieResult) : undefined),
        "BiRefNet exceeded 120 seconds. This device may not have enough processing capacity.",
      );
      return { ...result, totalMs: performance.now() - started };
    } catch (error) {
      dispose();
      throw error;
    } finally {
      if (session) idleTimer = setTimeout(dispose, SESSION_IDLE_MS);
    }
  };

  return {
    run(image: Blob, signal: AbortSignal) {
      const operation = queue.then(() => runQueued(image, signal));
      queue = operation.then(
        () => undefined,
        () => undefined,
      );
      return operation;
    },
    dispose,
  };
}

export async function segmentBackground(
  image: Blob,
  signal: AbortSignal,
): Promise<SelfieResult> {
  const runner = createBirefnetRunner();
  try {
    return await runner.run(image, signal);
  } finally {
    runner.dispose();
  }
}
