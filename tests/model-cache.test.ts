import { afterEach, describe, expect, it, vi } from "vitest";
import {
  hasModel,
  installModel,
  type ModelManifest,
} from "../src/ai/model-cache";
import { BIREFNET } from "../src/ai/birefnet-manifest";
import { GTCRN } from "../src/ai/gtcrn-manifest";
import { SELFIE } from "../src/ai/selfie-manifest";

const MODELS: readonly ModelManifest[] = [BIREFNET, GTCRN, SELFIE];
const TRUSTED_ORIGINS = new Set([
  "https://huggingface.co",
  "https://cdn.jsdelivr.net",
  "https://storage.googleapis.com",
]);

describe("pinned public model assets", () => {
  it("uses explicit HTTPS URLs for upstream files, never the application origin", () => {
    for (const model of MODELS) {
      expect(model.files.length).toBeGreaterThan(0);
      for (const file of model.files) {
        expect(file.url, `${model.cache}/${file.name}`).toMatch(/^https:\/\//);
        expect(TRUSTED_ORIGINS.has(new URL(file.url).origin)).toBe(true);
        expect(file.bytes).toBeGreaterThan(0);
        expect(file.sha256).toMatch(/^[a-f0-9]{64}$/);
      }
    }
  });

  it("rejects non-HTTPS and non-allowlisted asset origins before downloading", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    vi.stubGlobal("caches", {
      has: vi.fn().mockResolvedValue(false),
      open: vi.fn(),
      delete: vi.fn(),
    });
    const controller = new AbortController();
    const invalid: ModelManifest = {
      cache: "invalid-model",
      directory: "invalid",
      files: [
        {
          name: "weights.onnx",
          url: "https://attacker.invalid/weights.onnx",
          bytes: 1,
          sha256: "0".repeat(64),
        },
      ],
    };

    for (const url of [
      "https://attacker.invalid/weights.onnx",
      "http://cdn.jsdelivr.net/weights.onnx",
      "https://cdn.jsdelivr.net.attacker.invalid/weights.onnx",
    ]) {
      invalid.files[0].url = url;
      await expect(
        installModel(invalid, () => {}, controller.signal),
      ).rejects.toThrow(/untrusted origin/i);
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("stores verified artifacts under their immutable public URL cache keys", async () => {
    const manifest: ModelManifest = {
      cache: "pinned-model",
      directory: "unused-local-directory",
      files: [
        {
          name: "runtime.js",
          url: "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort.wasm.min.js",
          bytes: 3,
          sha256:
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
        },
      ],
    };
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([97, 98, 99]));
        controller.close();
      },
    });
    const keys = new Map<string, Response>();
    const cache = {
      match: vi.fn(async (key: string) => keys.get(key)?.clone()),
      put: vi.fn(async (key: string, response: Response) => {
        keys.set(key, response.clone());
      }),
    };
    vi.stubGlobal("caches", {
      has: vi.fn().mockResolvedValue(true),
      open: vi.fn().mockResolvedValue(cache),
      delete: vi.fn(),
    });
    const fetcher = vi.fn().mockResolvedValue(new Response(body));
    vi.stubGlobal("fetch", fetcher);

    await installModel(manifest, () => {}, new AbortController().signal);

    expect(fetcher).toHaveBeenCalledWith(manifest.files[0].url, {
      signal: expect.any(AbortSignal),
      credentials: "omit",
      cache: "no-store",
    });
    expect(cache.put).toHaveBeenCalledWith(
      manifest.files[0].url,
      expect.any(Response),
    );
    expect(await hasModel(manifest)).toBe(true);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});
