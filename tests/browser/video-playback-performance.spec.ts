import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";

test("1080p video preview keeps up with its source frame rate", async ({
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
      "testsrc2=size=1920x1080:rate=30:duration=7",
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
    name: "moving-1080p.mp4",
    mimeType: "video/mp4",
    buffer: video,
  });
  await expect(
    page.getByLabel("Position X (px)", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  const measurement = await page.evaluate(async () => {
    const canvas = document.querySelector<HTMLCanvasElement>(
      ".canvas-frame canvas",
    )!;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    const points = [
      [0.25, 0.25],
      [0.5, 0.25],
      [0.75, 0.25],
      [0.25, 0.5],
      [0.5, 0.5],
      [0.75, 0.5],
      [0.25, 0.75],
      [0.5, 0.75],
      [0.75, 0.75],
    ];
    const hashes: string[] = [];
    const frameTimes: number[] = [];
    const started = performance.now();
    let previous = "";
    await new Promise<void>((resolve) => {
      const sample = () => {
        const hash = points
          .map(([x, y]) => {
            const pixel = context.getImageData(
              Math.floor(canvas.width * x),
              Math.floor(canvas.height * y),
              1,
              1,
            ).data;
            return `${pixel[0]},${pixel[1]},${pixel[2]}`;
          })
          .join(";");
        if (hash !== previous) {
          previous = hash;
          frameTimes.push(performance.now());
          hashes.push(hash);
        }
        if (performance.now() - started < 4500) requestAnimationFrame(sample);
        else resolve();
      };
      requestAnimationFrame(sample);
    });
    const intervals = frameTimes.slice(1).map((t, i) => t - frameTimes[i]);
    const ordered = [...intervals].sort((a, b) => a - b);
    return {
      durationMs: performance.now() - started,
      changedFrames: hashes.length,
      fps: (hashes.length - 1) / ((performance.now() - started) / 1000),
      intervalMs: {
        p50: ordered[Math.floor(ordered.length * 0.5)],
        p95: ordered[Math.floor(ordered.length * 0.95)],
        max: ordered.at(-1),
      },
      canvas: { width: canvas.width, height: canvas.height },
    };
  });
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  console.log(`1080p playback measurement: ${JSON.stringify(measurement)}`);
  expect(
    measurement.changedFrames,
    JSON.stringify(measurement),
  ).toBeGreaterThan(100);
});
