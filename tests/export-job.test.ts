import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { startExport, type ExportRequest } from "../src/media/export";
import { createProject } from "../src/core/project";

// Only the browser Worker boundary is replaced. The export job is real.
class ExportWorker {
  static current: ExportWorker;
  onmessage?: (event: MessageEvent) => void;
  onerror?: () => void;
  messages: unknown[] = [];
  terminated = false;
  constructor() {
    ExportWorker.current = this;
  }
  postMessage(message: unknown) {
    this.messages.push(message);
  }
  terminate() {
    this.terminated = true;
  }
  emit(data: unknown) {
    this.onmessage?.({ data } as MessageEvent);
  }
}

const request: ExportRequest = {
  project: createProject("video"),
  assets: [],
  pcm: {},
  format: "mp4",
  bitrate: 4000000,
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("Worker", ExportWorker);
  vi.stubGlobal("navigator", { serviceWorker: { controller: null } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("settles cancellation even when the encoder Worker never responds", async () => {
  const progress: number[] = [];
  const job = startExport(request, (value) => progress.push(value));
  const worker = ExportWorker.current;
  const outcome = job.promise.then(
    () => "download",
    (error: DOMException) => error.name,
  );
  job.cancel();
  // Give normal Worker cleanup a chance before forcibly stopping a stuck codec.
  expect(worker.messages).toEqual([
    { ...request, streamDownload: false },
    { cancel: true },
  ]);
  await vi.advanceTimersByTimeAsync(1999);
  expect(worker.terminated).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(worker.terminated).toBe(true);
  expect(await outcome).toBe("AbortError");
  worker.emit({ progress: 1 });
  expect(progress).toEqual([]);
});

it("does not download a completed result received after Cancel", async () => {
  const job = startExport(request, () => {});
  const outcome = job.promise.then(
    () => "download",
    (error: DOMException) => error.name,
  );
  job.cancel();
  ExportWorker.current.emit({ result: { blob: new Blob(["mp4"]), size: 3 } });
  expect(await outcome).toBe("AbortError");
  expect(ExportWorker.current.terminated).toBe(true);
});

it("lets cooperative cancellation finish Worker cleanup without a lingering timer", async () => {
  const job = startExport(request, () => {});
  const outcome = job.promise.catch((error: DOMException) => error.name);
  job.cancel();
  ExportWorker.current.emit({ error: "Export cancelled" });
  expect(await outcome).toBe("AbortError");
  expect(vi.getTimerCount()).toBe(0);
});

it("preserves successful exports and ignores Cancel after completion", async () => {
  const progress: number[] = [];
  const job = startExport(request, (value) => progress.push(value));
  const result = { blob: new Blob(["mp4"]), size: 3 };
  ExportWorker.current.emit({ progress: 0.5 });
  ExportWorker.current.emit({ result });
  expect(await job.promise).toEqual(result);
  job.cancel();
  expect(progress).toEqual([0.5]);
  expect(ExportWorker.current.messages).toHaveLength(1);
  expect(vi.getTimerCount()).toBe(0);
});

it("still reports Worker errors and stops the failed Worker", async () => {
  const job = startExport(request, () => {});
  ExportWorker.current.onerror?.();
  await expect(job.promise).rejects.toThrow(/Worker failed/);
  expect(ExportWorker.current.terminated).toBe(true);
});

it("stops the Worker when posting the export request fails", async () => {
  const postMessage = vi
    .spyOn(ExportWorker.prototype, "postMessage")
    .mockImplementationOnce(() => {
      throw new DOMException("Could not clone the export request", "DataCloneError");
    });
  try {
    const job = startExport(request, () => {});
    await expect(job.promise).rejects.toMatchObject({ name: "DataCloneError" });
    expect(ExportWorker.current.terminated).toBe(true);
  } finally {
    postMessage.mockRestore();
  }
});

it("does not extend cancellation indefinitely when Cancel is repeated", async () => {
  const job = startExport(request, () => {});
  const outcome = job.promise.catch((error: DOMException) => error.name);
  job.cancel();
  await vi.advanceTimersByTimeAsync(1500);
  job.cancel();
  await vi.advanceTimersByTimeAsync(1000);
  expect(ExportWorker.current.terminated).toBe(true);
  expect(await outcome).toBe("AbortError");
  expect(ExportWorker.current.messages).toHaveLength(2);
});
