import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";

test("16-megapixel image export stays responsive", async ({ page }) => {
  const source = execFileSync("python3", [
    "-c",
    "from PIL import Image; import sys; Image.new('RGB',(4096,4096),(40,120,210)).save(sys.stdout.buffer,format='PNG')",
  ]);
  await page.goto("/#image");
  await page.locator("input[type=file]").setInputFiles({
    name: "16mp.png",
    mimeType: "image/png",
    buffer: source,
  });
  await expect(page.getByLabel("Rotation (°)", { exact: true })).toBeVisible();
  await page.getByLabel("Rotation (°)", { exact: true }).fill("13.7");
  await page.getByLabel("Rotation (°)", { exact: true }).blur();
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  const started = performance.now();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const file = await download;
  const elapsedMs = performance.now() - started;
  expect(await file.path()).toBeTruthy();
  console.log(
    `16mp image export measurement: ${JSON.stringify({ elapsedMs })}`,
  );
  expect(elapsedMs).toBeLessThan(2000);
});

test("180-second stereo WAV export stays responsive", async ({ page }) => {
  await page.goto("/#audio");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/large-mix.wav"));
  await expect(
    page.getByRole("button", { name: "audio: large-mix.wav", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const started = performance.now();
  const download = page.waitForEvent("download", { timeout: 180000 });
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const file = await download;
  const elapsedMs = performance.now() - started;
  expect(await file.path()).toBeTruthy();
  console.log(
    `180-second audio export measurement: ${JSON.stringify({ elapsedMs })}`,
  );
  expect(elapsedMs).toBeLessThan(5000);
});
