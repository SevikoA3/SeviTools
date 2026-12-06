import { afterEach, describe, expect, it, vi } from "vitest";

const { readModel } = vi.hoisted(() => ({ readModel: vi.fn() }));
vi.mock("../src/ai/model-cache", () => ({ readModel }));

import { createBirefnetRunner } from "../src/ai/birefnet";

class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  messages: { type: string }[] = [];
  terminate = vi.fn();

  constructor() {
    FakeWorker.instances.push(this);
  }

  postMessage(message: { type: string }) {
    this.messages.push(message);
    queueMicrotask(() => {
      const data =
        message.type === "init"
          ? { ready: true }
          : { png: new Blob(["png"]), width: 2, height: 1, loadMs: 12 };
      this.onmessage?.({ data } as MessageEvent);
    });
  }
}

describe("BiRefNet inference session", () => {
  it("loads and verifies the model once for repeated runs, then disposes the worker", async () => {
    readModel.mockResolvedValue([
      new ArrayBuffer(1),
      new ArrayBuffer(2),
      new ArrayBuffer(3),
    ]);
    vi.stubGlobal("Worker", FakeWorker);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:worker");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const runner = createBirefnetRunner();

    const first = await runner.run(new Blob(["first"]), new AbortController().signal);
    const second = await runner.run(new Blob(["second"]), new AbortController().signal);

    expect(readModel).toHaveBeenCalledTimes(1);
    expect(FakeWorker.instances).toHaveLength(1);
    expect(FakeWorker.instances[0].messages.map((message) => message.type)).toEqual([
      "init",
      "process",
      "process",
    ]);
    expect([first.width, second.width]).toEqual([2, 2]);

    runner.dispose();

    expect(FakeWorker.instances[0].terminate).toHaveBeenCalledOnce();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  readModel.mockReset();
  FakeWorker.instances = [];
});
