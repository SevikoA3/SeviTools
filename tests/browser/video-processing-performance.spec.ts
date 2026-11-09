import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";

test("1080p video export reports its measured processing time", async ({
  page,
}) => {
  const video = execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "testsrc2=size=1920x1080:rate=30:duration=4",
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-crf",
      "32",
      "-movflags",
      "frag_keyframe+empty_moov",
      "-f",
      "mp4",
      "pipe:1",
    ],
    { maxBuffer: 32 * 1024 * 1024 },
  );

  await page.goto("/#video");
  await page.locator("input[type=file]").setInputFiles({
    name: "export-1080p.mp4",
    mimeType: "video/mp4",
    buffer: video,
  });
  await expect(page.getByLabel("Rotation (°)", { exact: true })).toBeVisible();
  await page.getByLabel("Rotation (°)", { exact: true }).fill("13.7");
  await page.getByLabel("Rotation (°)", { exact: true }).blur();
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await page.getByLabel("Export format", { exact: true }).selectOption("webm");
  await page
    .getByLabel("Video bitrate", { exact: true })
    .selectOption("4000000");

  const started = performance.now();
  const download = page.waitForEvent("download", { timeout: 180000 });
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const file = await download;
  const path = await file.path();
  const elapsedMs = performance.now() - started;
  expect(path).toBeTruthy();
  console.log(`1080p export measurement: ${JSON.stringify({ elapsedMs })}`);
  expect(elapsedMs).toBeLessThan(5000);
});
