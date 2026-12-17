import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";

function videoFile(path: string, color: string) {
  execFileSync("ffmpeg", [
    "-v", "error", "-f", "lavfi", "-i", `color=${color}:s=160x90:r=30:d=1`,
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", path,
  ]);
  return path;
}

function tone(name: string, frequency: number, seconds: number) {
  return {
    name,
    mimeType: "audio/wav",
    buffer: execFileSync("ffmpeg", [
      "-v", "error", "-f", "lavfi", "-i",
      `sine=frequency=${frequency}:sample_rate=48000:duration=${seconds}`, "-f", "wav", "pipe:1",
    ]),
  };
}

async function saveDownload(page: Page, label: string, path: string) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: label, exact: true }).click();
  await (await download).saveAs(path);
}

async function pixel(player: Locator) {
  return player.evaluate((element) => {
    const video = element as HTMLVideoElement;
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return [];
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d")!;
    context.drawImage(video, 0, 0, 1, 1);
    return Array.from(context.getImageData(0, 0, 1, 1).data);
  });
}

async function rowPoints(rows: Locator, from: number, to: number) {
  const handle = rows.nth(from).locator(".merge-file-handle");
  await handle.scrollIntoViewIfNeeded();
  const target = rows.nth(to).locator(".merge-file-handle");
  await target.scrollIntoViewIfNeeded();
  const [a, b] = await Promise.all([handle.boundingBox(), target.boundingBox()]);
  return [a!, b!].map(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }));
}

test("merge video previews any source and exports in the dragged order", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const red = videoFile(testInfo.outputPath("red.mp4"), "red");
  const blue = videoFile(testInfo.outputPath("blue.mp4"), "blue");
  await page.goto("/#video-merge");
  const input = page.getByLabel("Choose local video files");
  await input.setInputFiles([red, blue]);
  const player = page.getByLabel("Source video preview");
  await expect.poll(async () => (await pixel(player))[0]).toBeGreaterThan(220);
  await page.getByRole("button", { name: "Preview blue.mp4", exact: true }).click();
  await expect.poll(async () => (await pixel(player))[2]).toBeGreaterThan(220);

  const rows = page.locator(".merge-file-list > li");
  const [from, to] = await rowPoints(rows, 1, 0);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await expect(rows.first()).toHaveAttribute("data-drop-edge", "before");
  await page.mouse.up();
  await expect(rows.first().getByRole("button", { name: "Preview blue.mp4" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await pixel(player))[2]).toBeGreaterThan(220);
  await page.screenshot({ path: "validation/merge-video-order-desktop.png" });

  const path = testInfo.outputPath("reordered.mp4");
  await page.getByRole("button", { name: "Merge videos", exact: true }).click();
  await saveDownload(page, "Download", path);
  const colors = [0.25, 1.25].map((seconds) => [...execFileSync("ffmpeg", [
    "-v", "error", "-ss", String(seconds), "-i", path, "-frames:v", "1",
    "-vf", "scale=1:1", "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1",
  ])]);
  expect(colors[0][2]).toBeGreaterThan(220);
  expect(colors[1][0]).toBeGreaterThan(220);
  writeFileSync("validation/merge-video-order.json", JSON.stringify(colors));

  const down = page.getByRole("button", { name: "Move blue.mp4 down" });
  await down.press("Space");
  await expect(down).toBeFocused();
  await expect(down).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByRole("region", { name: "Processed video output" })).toHaveCount(0);

  const [blueHandle, redHandle] = await rowPoints(rows, 1, 0);
  await page.mouse.move(blueHandle.x, blueHandle.y);
  await page.mouse.down();
  await page.mouse.move(redHandle.x, redHandle.y, { steps: 6 });
  await expect(rows.first()).toHaveAttribute("data-drop-edge", "before");
  await page.getByRole("button", { name: "Move red.mp4 down" }).press("Space");
  await page.mouse.up();
  await expect(rows.first().getByRole("button", { name: "Preview blue.mp4" })).toHaveAttribute("aria-pressed", "true");

  const picker = page.waitForEvent("filechooser");
  await page.getByRole("region", { name: "Videos to merge" })
    .getByRole("button", { name: "Replace files" }).click();
  await (await picker).setFiles([red, blue]);
  await expect(rows.first().getByRole("button", { name: "Preview red.mp4" })).toHaveAttribute("aria-pressed", "true");
});

test("a split result can preview a later video part", async ({ page }, testInfo) => {
  const source = videoFile(testInfo.outputPath("source.mp4"), "blue");
  await page.goto("/#video-split");
  await page.getByLabel("Choose local video").setInputFiles(source);
  const field = page.getByLabel("Part duration (seconds)");
  await field.fill("0.65");
  await field.press("Enter");
  await page.getByRole("button", { name: "Split video", exact: true }).click();
  const player = page.getByLabel("Processed video preview");
  const duration = () => player.evaluate((element) => (element as HTMLVideoElement).duration);
  await expect.poll(duration).toBeGreaterThan(0.6);
  await page.getByLabel("Preview video part").selectOption("1");
  await expect.poll(duration).toBeLessThan(0.45);
});

test.describe("touch audio reordering", () => {
  test.use({ viewport: { width: 320, height: 800 }, hasTouch: true, reducedMotion: "reduce" });

  test("the selected source stays selected and the exported audio follows the new order", async ({ page }, testInfo) => {
    const low = tone("low.wav", 440, 1);
    const high = tone("high.wav", 880, 1.5);
    await page.goto("/#mix-audio");
    await page.getByRole("button", { name: "Dark mode" }).tap();
    await page.getByLabel("Choose local audio files").setInputFiles([low, high]);
    const preview = page.getByLabel("Source audio preview");
    const duration = () => preview.evaluate((element) => (element as HTMLAudioElement).duration);
    await expect.poll(duration).toBeCloseTo(1);
    await page.getByRole("button", { name: "Preview high.wav" }).tap();
    await expect.poll(duration).toBeCloseTo(1.5);

    const rows = page.locator(".merge-file-list > li");
    const [from, to] = await rowPoints(rows, 1, 0);
    const session = await page.context().newCDPSession(page);
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [to] });
    await expect(rows.first()).toHaveAttribute("data-drop-edge", "before");
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(rows.first().getByRole("button", { name: "Preview high.wav" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByLabel("Clip 1 start (s)")).toHaveValue("0");
    await expect(page.getByLabel("Clip 2 start (s)")).toHaveValue("1.5");
    expect((await rows.first().locator(".merge-file-handle").boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.screenshot({ path: "validation/merge-audio-order-mobile-dark.png", fullPage: true });

    await page.getByRole("button", { name: "Mix audio", exact: true }).click();
    const path = testInfo.outputPath("reordered.wav");
    await saveDownload(page, "Download WAV", path);
    const crossings = [0.2, 1.7].map((seconds) => {
      const pcm = execFileSync("ffmpeg", [
        "-v", "error", "-ss", String(seconds), "-i", path, "-t", "0.5", "-af", "pan=mono|c0=c0",
        "-f", "s16le", "pipe:1",
      ]);
      let count = 0;
      for (let i = 2; i < pcm.length; i += 2)
        if (pcm.readInt16LE(i - 2) <= 0 && pcm.readInt16LE(i) > 0) count++;
      return count;
    });
    expect(crossings[0]).toBeCloseTo(440, 0);
    expect(crossings[1]).toBeCloseTo(220, 0);
    writeFileSync("validation/merge-audio-order.json", JSON.stringify(crossings));

    const start = page.getByLabel("Clip 1 start (s)");
    await start.fill("0.3");
    await start.press("Enter");
    const volume = page.getByLabel("Clip 1 volume (%)");
    await volume.fill("50");
    await volume.press("Enter");
    await page.getByRole("button", { name: "Move high.wav down" }).tap();
    await expect(page.getByLabel("Clip 2 start (s)")).toHaveValue("0.3");
    await expect(page.getByLabel("Clip 2 volume (%)")).toHaveValue("50");
    await expect(page.getByRole("button", { name: "Download WAV" })).toHaveCount(0);

    const picker = page.waitForEvent("filechooser");
    await page.getByRole("group", { name: "Clip timing and volume" })
      .getByRole("button", { name: "Replace files" }).tap();
    await (await picker).setFiles([high, low]);
    await expect(rows.first().getByRole("button", { name: "Preview high.wav" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByLabel("Clip 1 start (s)")).toHaveValue("0");
    await expect(page.getByLabel("Clip 1 volume (%)")).toHaveValue("100");
  });
});
