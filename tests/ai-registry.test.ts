import { describe, expect, it } from "vitest";
import { models } from "../src/ai/registry";

describe("AI model registry", () => {
  it("marks the four integrated local models ready and only the unintegrated upscaler blocked", () => {
    expect(models.filter((model) => model.status === "ready").map((model) => model.id)).toEqual([
      "mirage",
      "selfie",
      "gtcrn",
      "birefnet",
    ]);
    expect(models.filter((model) => model.status === "blocked").map((model) => model.id)).toEqual([
      "upscale",
    ]);
  });
});
