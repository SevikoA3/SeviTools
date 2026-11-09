import { test, expect } from "@playwright/test";
import path from "node:path";

test("audio imports decode PCM in a Worker, never constructing main-thread audio decoders or AudioBuffers", async ({
  page,
}) => {
  await page.addInitScript(() => {
    for (const name of ["AudioDecoder", "AudioBuffer"] as const) {
      const original = window[name];
      Object.defineProperty(window, name, {
        configurable: true,
        value: new Proxy(original, {
          construct() {
            throw new Error("Main-thread PCM decode forbidden in this test");
          },
        }),
      });
    }
  });
  const workers: string[] = [];
  page.on("worker", (worker) => workers.push(worker.url()));
  await page.goto("/#audio");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
  await expect(page.locator(".timeline-clip[data-kind=audio]")).toHaveCount(1);
  await expect(page.locator(".editor-status")).toContainText("is ready");
  await expect
    .poll(() => workers.some((url) => /decode\.worker/.test(url)))
    .toBe(true);
  await page
    .getByRole("button", { name: "Save project", exact: true })
    .click();
  await expect(page.locator(".editor-status")).toContainText("saved in this browser");
  await page.goto("/#video");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/video.mp4"));
  await expect(page.locator(".timeline-clip[data-kind=audio]")).toHaveCount(1);
  await expect(page.locator(".editor-status")).toContainText("is ready");
  expect(workers.filter((url) => /decode\.worker/.test(url))).toHaveLength(2);
});

test("pending import locks existing clip edits instead of silently overwriting them", async ({
  page,
}) => {
  await page.goto("/#audio");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
  await expect(page.locator(".timeline-clip")).toHaveCount(1);
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/decode\.worker-.*\.js$/, async (route) => {
    await held;
    await route.continue();
  });
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
  await expect(page.locator(".editor-status")).toContainText("Reading");
  try {
    await expect(
      page.getByLabel("Timeline start (s)", { exact: true }),
    ).toBeDisabled();
    await expect(page.getByLabel("Volume", { exact: true })).toBeDisabled();
    await expect(page.locator(".timeline-clip").first()).toBeDisabled();
  } finally {
    release();
  }
  await expect(page.locator(".timeline-clip")).toHaveCount(2);
  await expect(
    page.getByLabel("Timeline start (s)", { exact: true }),
  ).toBeEnabled();
});
