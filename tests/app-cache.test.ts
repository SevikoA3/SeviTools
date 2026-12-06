import { afterEach, describe, expect, it, vi } from "vitest";
import { clearApplicationCache } from "../src/core/app-cache";

describe("clearApplicationCache", () => {
  it("clears the application shell without deleting downloaded AI models", async () => {
    const cacheNames = [
      "sevitools-shell-build-1",
      "sevitools-model-birefnet",
      "unrelated-cache",
    ];
    const cacheStorage = {
      keys: vi.fn().mockResolvedValue(cacheNames),
      delete: vi.fn().mockResolvedValue(true),
    };
    vi.stubGlobal("caches", cacheStorage);

    await clearApplicationCache();

    expect(cacheStorage.delete).toHaveBeenCalledTimes(1);
    expect(cacheStorage.delete).toHaveBeenCalledWith("sevitools-shell-build-1");
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});
