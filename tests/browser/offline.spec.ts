import { test, expect } from "@playwright/test";
import path from "node:path";
test("cold cache, offline editor, reduced motion, mobile transform and honest AI blockers", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true);
  await page.screenshot({
    path: "validation/desktop-light.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Dark mode" }).click();
  await page.screenshot({
    path: "validation/desktop-dark.png",
    fullPage: true,
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "validation/mobile-catalog.png",
    fullPage: true,
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("link", { name: /Crop image/ })).toBeVisible();
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/image.png"));
  await expect(page.getByLabel("Rotation (°)")).toBeVisible();
  await page.getByLabel("Rotation (°)").fill("13.7");
  await page.getByLabel("Rotation (°)").blur();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "validation/mobile-editor.png",
    fullPage: true,
  });
  const d = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  await (await d).saveAs(path.resolve("tests/fixtures/offline-image.png"));
  page.once("dialog", (dialog) => dialog.accept());
  await page.goto("/#ai");
  await expect(page.getByText(/Real-ESRGAN|YouTube|BLOCKED/i)).toHaveCount(0);
  await expect(page.locator(".model-card")).toHaveCount(4);
  await expect(
    page.getByRole("button", { name: /Download|Analyze|Remove background/i }),
  ).toHaveCount(0);
});
test("missing codec blocks input with a reason, never silently drops audio", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "VideoDecoder", {
      value: undefined,
      configurable: true,
    });
    Object.defineProperty(window, "AudioDecoder", {
      value: undefined,
      configurable: true,
    });
  });
  await page.goto("/#video");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/video.mp4"));
  await expect(page.locator(".editor-status")).toContainText(
    /Decoder|decoder|unavailable/,
  );
  await expect(page.locator(".timeline-clip")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Export file", exact: true }),
  ).toBeDisabled();
});
