import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";

const tone = execFileSync("ffmpeg", [
  "-v",
  "error",
  "-f",
  "lavfi",
  "-i",
  "aevalsrc=0.25*sin(2*PI*440*t):s=48000:d=2",
  "-c:a",
  "pcm_s16le",
  "-f",
  "wav",
  "pipe:1",
]);
const input = { name: "tone.wav", mimeType: "audio/wav", buffer: tone };

async function setNumber(page: Page, label: string, value: string) {
  const field = page.getByLabel(label, { exact: true });
  await field.fill(value);
  await field.blur();
}

async function samples(page: Page, label = "Download WAV") {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: label, exact: true }).click();
  const path = (await (await download).path())!;
  const pcm = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-i",
    path,
    "-ac",
    "1",
    "-ar",
    "48000",
    "-f",
    "f32le",
    "pipe:1",
  ]);
  return new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4);
}

function peak(pcm: Float32Array, start: number, end: number) {
  return pcm
    .subarray(start * 48000, end * 48000)
    .reduce((max, value) => Math.max(max, Math.abs(value)), 0);
}

test("trim, remove and split export the requested sample ranges", async ({
  page,
}) => {
  page.on("dialog", (dialog) => dialog.accept());
  for (const [route, title, length] of [
    ["trim-audio", "Trim audio", 0.75],
    ["remove-audio-section", "Remove audio section", 1.25],
  ] as const) {
    await page.goto(`/#${route}`);
    await page.getByLabel("Choose local audio").setInputFiles(input);
    const action = page.getByRole("button", { name: title, exact: true });
    if (route === "remove-audio-section") {
      await expect(action).toBeDisabled();
      await expect(action).toHaveAccessibleDescription(
        "Select a shorter range so some audio remains.",
      );
    }
    await setNumber(page, "Start time (s)", "0.25");
    await setNumber(page, "End time (s)", "1");
    await action.click();
    const pcm = await samples(page);
    expect(pcm.length).toBe(length * 48000);
    expect(peak(pcm, 0, length)).toBeGreaterThan(0.1);
  }
  await page.goto("/#split-audio");
  await page.getByLabel("Choose local audio").setInputFiles(input);
  await setNumber(page, "Split time (s)", "0.75");
  await page.getByRole("button", { name: "Split audio", exact: true }).click();
  expect((await samples(page, "Download part 1 (WAV)")).length).toBe(36000);
  expect((await samples(page, "Download part 2 (WAV)")).length).toBe(60000);
});

test("separate volume, fades and pitch pages apply their settings to the downloaded audio", async ({
  page,
}) => {
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/#audio-volume");
  await page.getByLabel("Choose local audio").setInputFiles(input);
  await setNumber(page, "Volume (%)", "50");
  await page.getByRole("button", { name: "Adjust volume" }).click();
  expect(peak(await samples(page), 0, 2)).toBeCloseTo(0.177, 2);

  await page.goto("/#fade-audio");
  await page.getByLabel("Choose local audio").setInputFiles(input);
  await setNumber(page, "Fade in (s)", "0.5");
  await setNumber(page, "Fade out (s)", "0.5");
  await page.getByRole("button", { name: "Apply fades" }).click();
  const faded = await samples(page);
  expect(peak(faded, 0.75, 1.25)).toBeGreaterThan(0.34);
  expect(peak(faded, 0, 0.1)).toBeLessThan(0.08);
  expect(peak(faded, 1.9, 2)).toBeLessThan(0.08);

  await page.goto("/#audio-pitch");
  await page.getByLabel("Choose local audio").setInputFiles(input);
  await setNumber(page, "Pitch (semitones)", "12");
  await page.getByRole("button", { name: "Shift pitch" }).click();
  const shifted = await samples(page);
  expect(shifted.length).toBe(96000);
  let crossings = 0;
  for (let i = 24001; i < 72000; i++) {
    if (shifted[i - 1] <= 0 && shifted[i] > 0) crossings++;
  }
  expect(crossings).toBeGreaterThan(870);
  expect(crossings).toBeLessThan(890);
});

test("mix audio joins clips by default and allows an explicit overlap", async ({
  page,
}) => {
  await page.goto("/#mix-audio");
  await page
    .getByLabel("Choose local audio files")
    .setInputFiles([input, { ...input, name: "second.wav" }]);
  await page.getByRole("button", { name: "Mix audio", exact: true }).click();
  expect((await samples(page)).length).toBe(192000);
  await setNumber(page, "Clip 2 start (s)", "1");
  await page.getByRole("button", { name: "Mix audio", exact: true }).click();
  const mixed = await samples(page);
  expect(mixed.length).toBe(144000);
  expect(peak(mixed, 1, 2)).toBeCloseTo(2 * peak(mixed, 0, 1), 2);
});

test("audio converter exports a WAV without opening a project", async ({
  page,
}) => {
  await page.goto("/#convert-audio");
  await page.getByLabel("Choose local audio").setInputFiles(input);
  await page
    .getByRole("button", { name: "Convert audio", exact: true })
    .click();
  expect((await samples(page)).length).toBe(96000);
  await expect(page.getByRole("button", { name: "Save project" })).toHaveCount(
    0,
  );
});
