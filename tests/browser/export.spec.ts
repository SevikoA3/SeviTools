import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";
const fixtures = path.resolve("tests/fixtures");
test("exports mixed WAV with correct offsets through Worker, no upload requests", async ({
  page,
}) => {
  const requests: { url: string; method: string }[] = [];
  page.on("request", (r) =>
    requests.push({ url: r.url(), method: r.method() }),
  );
  await page.goto("/#audio");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.join(fixtures, "voice.wav"));
  await expect(page.getByLabel("Timeline start (s)")).toBeVisible();
  await page.getByLabel("Timeline start (s)").fill("5");
  await page.getByLabel("Timeline start (s)").blur();
  await page
    .locator("input[type=file]")
    .setInputFiles(path.join(fixtures, "voice.wav"));
  await expect(page.locator(".timeline-clip[data-kind=audio]")).toHaveCount(2);
  await page.getByLabel("Timeline start (s)").fill("12");
  await page.getByLabel("Timeline start (s)").blur();
  const result = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const file = await result;
  await file.saveAs(path.join(fixtures, "mix.wav"));
  await expect(page.locator(".editor-status")).toContainText("Export complete");
  expect(
    requests.filter(
      (r) =>
        r.method !== "GET" ||
        (!r.url.startsWith("http://127.0.0.1:4174/") &&
          !r.url.startsWith("blob:")),
    ),
  ).toEqual([]);
  const entries = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const result = [];
    for await (const [name] of (root as any).entries())
      if (name.startsWith("sevitools-job-")) result.push(name);
    return result;
  });
  expect(entries).toEqual([]);
});
test("exports transformed video and frame at requested playhead; cancel then retry completes", async ({
  page,
}) => {
  await page.goto("/#video");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.join(fixtures, "video.mp4"));
  await expect(page.getByLabel("Rotation (°)")).toBeVisible();
  await page.getByLabel("Rotation (°)").fill("13.7");
  await page.getByLabel("Rotation (°)").blur();
  await page.getByLabel("Playhead (HH:MM:SS)").fill("2");
  await page.getByLabel("Playhead (HH:MM:SS)").blur();
  const frame = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save frame at 2.000s" }).click();
  await (await frame).saveAs(path.join(fixtures, "frame.png"));
  // This fixture intentionally exercises WebM re-encoding, not source-default MP4 copying.
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await page.getByLabel("Export format", { exact: true }).selectOption("webm");
  await page
    .getByLabel("Video bitrate", { exact: true })
    .selectOption("4000000");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator(".editor-status")).toContainText(/cancelled/i);
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  await (await file).saveAs(path.join(fixtures, "video-export.webm"));
  await expect(page.locator(".editor-status")).toContainText("Export complete");
});

test("1080p sequential export preserves expected frame and audio timing", async ({
  page,
}) => {
  const source = execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "testsrc2=size=1920x1080:rate=30:duration=4",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=48000:duration=4",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-crf",
      "32",
      "-c:a",
      "aac",
      "-shortest",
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
    name: "1080p-audio.mp4",
    mimeType: "video/mp4",
    buffer: source,
  });
  await expect(page.getByLabel("Rotation (°)", { exact: true })).toBeVisible();
  await page.getByLabel("Rotation (°)", { exact: true }).fill("13.7");
  await page.getByLabel("Rotation (°)", { exact: true }).blur();
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await page.getByLabel("Export format", { exact: true }).selectOption("webm");
  await page
    .getByLabel("Video bitrate", { exact: true })
    .selectOption("4000000");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const file = await download;
  const result = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration:stream=codec_type,width,height",
        "-of",
        "json",
        (await file.path())!,
      ],
      { encoding: "utf8" },
    ),
  );
  expect(Number(result.format.duration)).toBeGreaterThan(3.95);
  expect(Number(result.format.duration)).toBeLessThan(4.1);
  expect(result.streams).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        codec_type: "video",
        width: 1920,
        height: 1080,
      }),
      expect.objectContaining({ codec_type: "audio" }),
    ]),
  );
});
