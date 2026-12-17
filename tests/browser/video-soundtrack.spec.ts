import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

function tone(seconds: number) {
  return {
    name: "added-880.wav",
    mimeType: "audio/wav",
    buffer: execFileSync("ffmpeg", [
      "-v", "error", "-f", "lavfi", "-i",
      `sine=frequency=880:sample_rate=48000:duration=${seconds}`,
      "-f", "wav", "pipe:1",
    ]),
  };
}

async function exportFile(page: Page, path: string) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export video", exact: true }).click();
  await (await download).saveAs(path);
  return path;
}

function inspect(path: string) {
  return JSON.parse(execFileSync("ffprobe", [
    "-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration",
    "-of", "json", path,
  ], { encoding: "utf8" }));
}

function levels(path: string, start: number) {
  const sampleRate = 48000;
  const pcm = execFileSync("ffmpeg", [
    "-v", "error", "-ss", String(start), "-i", path, "-t", "0.2",
    "-af", "pan=mono|c0=c0", "-ar", String(sampleRate), "-f", "f32le", "pipe:1",
  ]);
  return [440, 880].map((frequency) => {
    let real = 0;
    let imaginary = 0;
    const frames = pcm.length / 4;
    for (let i = 0; i < frames; i++) {
      const phase = (2 * Math.PI * frequency * i) / sampleRate;
      const amplitude = pcm.readFloatLE(i * 4);
      real += amplitude * Math.cos(phase);
      imaginary += amplitude * Math.sin(phase);
    }
    return (2 * Math.hypot(real, imaginary)) / frames;
  });
}

test("the Video tool mixes one added track, mutes the original, and keeps the picture duration", async ({ page }, testInfo) => {
  const source = testInfo.outputPath("original-440.mp4");
  execFileSync("ffmpeg", [
    "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=160x90:rate=30:duration=2",
    "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=2",
    "-c:v", "libx264", "-c:a", "aac", "-movflags", "+faststart", source,
  ]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#videos");
  await page.locator("main").getByRole("link", { name: /Add audio to video/ }).click();
  await expect(page.getByRole("heading", { name: "Add audio to video" })).toBeVisible();
  await page.getByLabel("Choose local video").setInputFiles(source);
  await expect(page.getByText("No added audio")).toBeVisible();
  await page.getByLabel("Choose local audio").setInputFiles(tone(3));
  await expect(page.getByText("Added audio ends with the video.")).toBeVisible();
  const timeline = page.getByRole("region", { name: "Timeline", exact: true });
  const media = timeline.getByRole("group", { name: "Media files" });
  await media.getByRole("button", { name: "Replace video" }).focus();
  await page.keyboard.press("Tab");
  await expect(media.getByRole("button", { name: "Replace audio" })).toBeFocused();
  const slider = timeline.getByRole("slider", { name: "Timeline playhead" });
  const mute = timeline.getByRole("button", { name: "Mute original audio" });
  await expect(mute).toHaveAttribute("aria-pressed", "false");
  await expect(mute).toHaveAccessibleDescription("Sound on");
  await slider.press("End");
  await expect(slider).toHaveAttribute("aria-valuetext", "2.00 of 2.00 seconds");
  await slider.press("Home");
  const canvas = page.getByRole("img", { name: "Video preview" });
  await expect.poll(() => canvas.evaluate((element) => {
    const canvas = element as HTMLCanvasElement;
    return canvas.getContext("2d")!.getImageData(0, 0, 1, 1).data[3];
  })).toBe(255);
  await timeline.getByRole("button", { name: "Play preview" }).press("Enter");
  await expect(timeline.getByRole("button", { name: "Pause preview" })).toBeVisible();
  await timeline.getByRole("button", { name: "Pause preview" }).press("Space");
  await slider.press("Home");
  await page.screenshot({ path: "validation/video-soundtrack-desktop.png" });

  const format = page.getByLabel("Export format");
  await format.selectOption("webm");
  const mixed = await exportFile(page, testInfo.outputPath("mixed.webm"));
  await mute.press("Space");
  await expect(mute).toHaveAttribute("aria-pressed", "true");
  await expect(mute).toHaveAccessibleDescription("Sound muted");
  await format.selectOption("mp4");
  const replaced = await exportFile(page, testInfo.outputPath("replacement.mp4"));
  await page.getByLabel("Choose local audio").setInputFiles(tone(1));
  await expect(page.getByText("Added audio ends with the video.")).toHaveCount(0);
  await format.selectOption("webm");
  const short = await exportFile(page, testInfo.outputPath("short-audio.webm"));
  const results = { mixed: inspect(mixed), replaced: inspect(replaced), levels: {
    mixed: levels(mixed, 0.35), replaced: levels(replaced, 0.35), end: levels(replaced, 1.70),
    shortStart: levels(short, 0.35), shortEnd: levels(short, 1.70),
  } };
  for (const output of [results.mixed, results.replaced]) {
    expect(output.streams).toEqual([
      { codec_type: "video", width: 160, height: 90 }, { codec_type: "audio" },
    ]);
    expect(Number(output.format.duration)).toBeCloseTo(2, 1);
  }
  expect(results.levels.mixed[0]).toBeGreaterThan(0.08);
  expect(results.levels.mixed[1]).toBeGreaterThan(0.08);
  expect(results.levels.replaced[0]).toBeLessThan(0.005);
  expect(results.levels.replaced[1]).toBeGreaterThan(0.08);
  expect(results.levels.end[1]).toBeGreaterThan(0.08);
  expect(results.levels.shortStart[1]).toBeGreaterThan(0.08);
  expect(results.levels.shortEnd[1]).toBeLessThan(0.005);
  writeFileSync("validation/video-soundtrack-output.json", JSON.stringify(results, null, 2) + "\n");
});

test.describe("touch timeline", () => {
  test.use({ viewport: { width: 320, height: 760 }, hasTouch: true, reducedMotion: "reduce" });

  test("keeps replace controls adjacent and explains mute for a video without an audio track", async ({ page }, testInfo) => {
    const silent = testInfo.outputPath("silent.mp4");
    execFileSync("ffmpeg", [
      "-v", "error", "-i", "tests/fixtures/video.mp4", "-t", "1",
      "-map", "0:v:0", "-c:v", "copy", silent,
    ]);
    await page.goto("/#add-audio-to-video");
    await page.getByRole("button", { name: "Dark mode" }).tap();
    await page.getByLabel("Choose local video").setInputFiles(silent);
    const mute = page.getByRole("button", { name: "Mute original audio" });
    await expect(mute).toBeVisible();
    await expect(mute).toBeDisabled();
    await expect(mute).toHaveAccessibleDescription("This video has no audio track.");
    await page.getByLabel("Choose local audio").setInputFiles(tone(1));
    const media = page.getByRole("group", { name: "Media files" });
    const replaceVideo = media.getByRole("button", { name: "Replace video" });
    const replaceAudio = media.getByRole("button", { name: "Replace audio" });
    await expect(replaceAudio).toBeEnabled();
    const videoBox = (await replaceVideo.boundingBox())!;
    const audioBox = (await replaceAudio.boundingBox())!;
    expect(Math.abs(videoBox.y - audioBox.y)).toBeLessThanOrEqual(1);
    expect(videoBox.height).toBeGreaterThanOrEqual(44);
    expect(audioBox.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await expect(page.getByRole("button", { name: "Export video" })).toBeEnabled();
    await page.screenshot({ path: "validation/video-soundtrack-silent-mobile-dark.png", fullPage: true });

    const picker = page.waitForEvent("filechooser");
    await replaceVideo.tap();
    await (await picker).setFiles("tests/fixtures/video.mp4");
    await expect(mute).toBeEnabled();
    await expect(mute).toHaveAccessibleDescription("Sound on");
    await mute.tap();
    await expect(mute).toHaveAccessibleDescription("Sound muted");
    await mute.tap();
    await expect(mute).toHaveAccessibleDescription("Sound on");
    await expect(replaceAudio).toBeEnabled();
  });

  test("an invalid replacement keeps the short added audio and it can be removed", async ({ page }) => {
    await page.goto("/#add-audio-to-video");
    await page.getByRole("button", { name: "Dark mode" }).tap();
    await page.getByLabel("Choose local video").setInputFiles("tests/fixtures/video.mp4");
    const audioInput = page.getByLabel("Choose local audio");
    await audioInput.setInputFiles(tone(1));
    const waveform = page.getByRole("img", { name: "Source audio waveform" });
    await expect(waveform).toBeVisible();
    await audioInput.setInputFiles({ name: "broken.wav", mimeType: "audio/wav", buffer: Buffer.from("invalid") });
    await expect(page.locator(".editor-status.error")).toContainText("broken.wav");
    await expect(waveform).toBeVisible();
    await expect(page.getByText("added-880.wav", { exact: true })).toBeVisible();
    const mute = page.getByRole("button", { name: "Mute original audio" });
    const slider = page.getByRole("slider", { name: "Timeline playhead" });
    const replace = page.getByRole("button", { name: "Replace audio" });
    await mute.tap();
    await expect(mute).toHaveAttribute("aria-pressed", "true");
    for (const control of [mute, replace, slider])
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.screenshot({ path: "validation/video-soundtrack-mobile-dark.png", fullPage: true });
    await page.getByRole("button", { name: "Remove audio", exact: true }).tap();
    await expect(page.getByRole("button", { name: "Add audio", exact: true })).toBeFocused();
    await expect(page.getByText("No added audio")).toBeVisible();
    await expect(waveform).toHaveCount(0);
  });
});
