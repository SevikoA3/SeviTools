import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";

test("a stalled export can be cancelled and retried as MP4 with audible AAC", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    let stalled = false;
    window.Worker = class extends NativeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        if (!stalled && String(url).includes("/export.worker-")) {
          stalled = true;
          // Simulate an encoder wait which never resolves or handles Cancel.
          const script = URL.createObjectURL(
            new Blob(["self.onmessage = () => {}"], {
              type: "text/javascript",
            }),
          );
          super(script, options);
          URL.revokeObjectURL(script);
        } else super(url, options);
      }
    } as typeof Worker;
  });
  let downloads = 0;
  page.on("download", () => downloads++);
  await page.goto("/#video");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/video.mp4"));
  await expect(
    page.getByLabel("Source out (s)", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Source out (s)", { exact: true }).fill("1");
  await page.getByLabel("Source out (s)", { exact: true }).blur();
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await page.getByLabel("Export format", { exact: true }).selectOption("mp4");
  const exportButton = page.getByRole("button", {
    name: "Export file",
    exact: true,
  });
  await exportButton.click();
  const cancel = page.getByRole("button", { name: "Cancel", exact: true });
  await expect(cancel).toBeVisible();
  await cancel.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".editor-status")).toContainText(/cancelled/i);
  await expect(exportButton).toBeEnabled();
  await expect(cancel).toHaveCount(0);
  expect(downloads).toBe(0);
  await page.screenshot({ path: "validation/export-cancel-recovered.png" });

  const pending = page.waitForEvent("download");
  await exportButton.click();
  const download = await pending;
  const output = path.resolve("validation/export-recovery-mp4-audio.mp4");
  await download.saveAs(output);
  await expect(page.locator(".editor-status")).toContainText("Export complete");
  expect(downloads).toBe(1);
  const probe = JSON.parse(
    execFileSync(
      "ffprobe",
      ["-v", "error", "-show_streams", "-show_format", "-of", "json", output],
      { encoding: "utf8" },
    ),
  );
  expect(probe.streams).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ codec_type: "video", codec_name: "h264" }),
      expect.objectContaining({
        codec_type: "audio",
        codec_name: "aac",
        sample_rate: "48000",
        channels: 2,
      }),
    ]),
  );
  expect(Number(probe.format.duration)).toBeGreaterThanOrEqual(0.99);
  expect(Number(probe.format.duration)).toBeLessThan(1.1);
  // Independent decode verifies real audio, not merely an AAC track header.
  const audio = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-i",
    output,
    "-vn",
    "-f",
    "f32le",
    "pipe:1",
  ]);
  let squareSum = 0;
  for (let i = 0; i < audio.length; i += 4)
    squareSum += audio.readFloatLE(i) ** 2;
  expect(Math.sqrt(squareSum / (audio.length / 4))).toBeGreaterThan(0.01);
  execFileSync("ffmpeg", ["-v", "error", "-i", output, "-f", "null", "-"]);
});
