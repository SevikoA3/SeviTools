import { test, expect, type Page } from "@playwright/test";
import path from "node:path";
import { execFileSync } from "node:child_process";
async function number(page: Page, label: string, value: string) {
  const input = page.getByLabel(label, { exact: true });
  await input.fill(value);
  await input.blur();
}
async function volume(page: Page, steps: number) {
  const input = page.getByLabel("Volume", { exact: true });
  await input.focus();
  await page.keyboard.press("Home");
  for (let i = 0; i < steps; i++) await page.keyboard.press("ArrowRight");
}

test("WAV export mixes overlapping sources at 5s/12s with independent gain, fades, source trim, and mute", async ({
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
      "sine=frequency=440:sample_rate=48000:duration=18",
      "-c:a",
      "pcm_s16le",
      "-f",
      "wav",
      "pipe:1",
    ],
    { maxBuffer: 4 * 1024 * 1024 },
  );
  await page.goto("/#audio");
  await page.locator("input[type=file]").setInputFiles({
    name: "tone18.wav",
    mimeType: "audio/wav",
    buffer: source,
  });
  await number(page, "Timeline start (s)", "5");
  await volume(page, 25);
  await number(page, "Fade-in (s)", "1");
  await number(page, "Fade-out (s)", "2");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
  await expect(
    page.getByRole("button", { name: "audio: voice.wav", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await number(page, "Timeline start (s)", "12");
  await number(page, "Source in (s)", "0.5");
  await number(page, "Source out (s)", "5.5");
  await volume(page, 50);
  await number(page, "Fade-in (s)", "0.5");
  await number(page, "Fade-out (s)", "0.5");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  await (await download).saveAs(path.resolve("tests/fixtures/overlap.wav"));
  await page
    .getByRole("button", { name: "Mute track A2", exact: true })
    .click();
  const muted = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  await (await muted).saveAs(path.resolve("tests/fixtures/overlap-muted.wav"));
  const result = execFileSync(
    "python3",
    [path.resolve("scripts/check-audio-overlap.py")],
    { encoding: "utf8" },
  );
  expect(JSON.parse(result).wav.max_sample_error).toBeLessThanOrEqual(
    1 / 32768,
  );
});

test("video source audio is mixed once after split/unlink with overlapping voiceover", async ({
  page,
}) => {
  await page.goto("/#video");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/video.mp4"));
  await number(page, "Timeline start (s)", "5");
  await number(page, "Playhead (HH:MM:SS)", "12");
  await page
    .getByRole("button", { name: "Split at playhead", exact: true })
    .click();
  await page.locator('.timeline-clip[data-kind="audio"]').first().click();
  await page.getByRole("button", { name: "Unlink audio", exact: true }).click();
  await volume(page, 50);
  await page.locator('.timeline-clip[data-kind="audio"]').nth(1).click();
  await page.getByRole("button", { name: "Unlink audio", exact: true }).click();
  await volume(page, 50);
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
  await expect(
    page.getByRole("button", { name: "audio: voice.wav", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await number(page, "Timeline start (s)", "12");
  await volume(page, 25);
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await page.getByLabel("Export format", { exact: true }).selectOption("webm");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  await (
    await download
  ).saveAs(path.resolve("tests/fixtures/overlap-video.webm"));
  const result = JSON.parse(
    execFileSync(
      "python3",
      [path.resolve("scripts/check-audio-overlap.py"), "--video"],
      { encoding: "utf8" },
    ),
  );
  expect(result.video.source_only_amplitude_ratio).toBeGreaterThan(0.95);
  expect(result.video.source_only_amplitude_ratio).toBeLessThan(1.05);
});
