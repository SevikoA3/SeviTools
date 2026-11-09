import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";

// Four one-second bands: silence, 0.25 sine, silence, 0.75 sine.
// The two halves must not repeat the complete source envelope after a cut.
function sourceWav() {
  const rate = 48000,
    frames = rate * 4;
  const wav = Buffer.alloc(44 + frames * 2);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) {
    const amplitude = [0, 0.25, 0, 0.75][Math.floor(i / rate)];
    wav.writeInt16LE(
      Math.round(amplitude * Math.sin((2 * Math.PI * 200 * i) / rate) * 32767),
      44 + i * 2,
    );
  }
  return wav;
}

for (const kind of ["audio", "video"]) {
  test(`${kind}: split and trimmed waveforms show only their source region`, async ({
    page,
  }) => {
    const wav = sourceWav();
    const source =
      kind === "audio"
        ? wav
        : execFileSync(
            "ffmpeg",
            [
              "-v",
              "error",
              "-i",
              path.resolve("tests/fixtures/video.mp4"),
              "-f",
              "wav",
              "-i",
              "pipe:0",
              "-t",
              "4",
              "-map",
              "0:v:0",
              "-map",
              "1:a:0",
              "-c:v",
              "copy",
              "-c:a",
              "aac",
              "-movflags",
              "frag_keyframe+empty_moov",
              "-f",
              "mp4",
              "pipe:1",
            ],
            { input: wav, maxBuffer: 8 * 1024 * 1024 },
          );
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/#${kind}`);
    await page.locator("input[type=file]").setInputFiles({
      name: `bands.${kind === "audio" ? "wav" : "mp4"}`,
      mimeType: kind === "audio" ? "audio/wav" : "video/mp4",
      buffer: source,
    });
    const clips = page.locator(".timeline-clip[data-kind=audio]");
    await expect(clips).toHaveCount(1);
    const peaks = async (index: number) =>
      clips
        .nth(index)
        .locator(".waveform")
        .evaluate((svg) => {
          const line = [...svg.querySelectorAll("line")];
          const top = line.length
            ? line.map((line) => Number(line.getAttribute("y1")))
            : [
                ...svg
                  .querySelector("path")!
                  .getAttribute("d")!
                  .matchAll(/L[\d.]+,([\d.-]+)/g),
              ].map((match) => Number(match[1]));
          const count = line.length || top.length / 2;
          return [0.25, 0.75].map(
            (fraction) => (40 - top[Math.floor(count * fraction)]) / 36,
          );
        });
    await page.keyboard.press("c");
    const ruler = (await page.locator(".timeline-ruler").boundingBox())!;
    const box = (await clips.boundingBox())!;
    await page.mouse.click(ruler.x + 72, box.y + box.height / 2);
    await expect(clips).toHaveCount(2);
    const left = await peaks(0),
      right = await peaks(1);
    expect(left[0]).toBeLessThan(0.01);
    expect(left[1]).toBeCloseTo(0.25, 1);
    expect(right[0]).toBeLessThan(0.01);
    expect(right[1]).toBeCloseTo(0.75, 1);
    // Repeated cut: 2–3s is silent; 3–4s is the loud band.
    await page.mouse.click(ruler.x + 108, box.y + box.height / 2);
    await expect(clips).toHaveCount(3);
    expect(Math.max(...(await peaks(1)))).toBeLessThan(0.01);
    for (const peak of await peaks(2)) expect(peak).toBeCloseTo(0.75, 1);
    await page.keyboard.press("v");
    await clips.last().click();
    await expect(page.getByLabel("Source in (s)", { exact: true })).toHaveValue(
      "3",
    );
    await page.getByLabel("Source in (s)", { exact: true }).fill("2");
    await page.getByLabel("Source in (s)", { exact: true }).blur();
    expect((await peaks(2))[0]).toBeLessThan(0.01);
    expect((await peaks(2))[1]).toBeCloseTo(0.75, 1);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    for (const peak of await peaks(2)) expect(peak).toBeCloseTo(0.75, 1);
    await page.screenshot({
      path: path.resolve(`validation/timeline-waveform-${kind}.png`),
    });
    if (kind === "audio") {
      const download = page.waitForEvent("download");
      await page
        .getByRole("button", { name: "Export file", exact: true })
        .click();
      const output = path.resolve("validation/timeline-waveform-split.wav");
      await (await download).saveAs(output);
      const pcm = execFileSync(
        "ffmpeg",
        [
          "-v",
          "error",
          "-i",
          output,
          "-ar",
          "48000",
          "-ac",
          "1",
          "-f",
          "s16le",
          "pipe:1",
        ],
        { maxBuffer: 1024 * 1024 },
      );
      expect(pcm.length).toBe(384000);
      let maxError = 0;
      for (let i = 0; i < 192000; i++)
        maxError = Math.max(
          maxError,
          Math.abs(pcm.readInt16LE(i * 2) - wav.readInt16LE(44 + i * 2)),
        );
      // Source and export both use 48kHz; only PCM quantization may differ.
      expect(maxError).toBeLessThanOrEqual(2);
    }
  });
}

test("waveform detail follows screen pixels at maximum zoom and keeps brief transients", async ({
  page,
}) => {
  const wav = sourceWav();
  // Replace the quiet first second with two isolated, one-sample clicks.
  wav.writeInt16LE(32767, 44 + 143 * 2);
  wav.writeInt16LE(16384, 44 + 24001 * 2);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#audio");
  await page.locator("input[type=file]").setInputFiles({
    name: "transients.wav",
    mimeType: "audio/wav",
    buffer: wav,
  });
  const wave = page.locator(".timeline-clip .waveform");
  await expect(wave).toBeVisible();
  const geometry = () =>
    wave.evaluate((svg) => {
      const width = svg.getBoundingClientRect().width;
      const path = svg.querySelector("path");
      const points = [
        ...(path?.getAttribute("d") ?? "").matchAll(/L([\d.]+),([\d.-]+)/g),
      ].map((match) => [Number(match[1]), Number(match[2])]);
      const bins = points.length / 2;
      return {
        width,
        bins,
        peak: Math.max(
          0,
          ...points.slice(0, bins).map(([, y]) => (40 - y) / 36),
        ),
      };
    });
  await expect.poll(async () => (await geometry()).bins).toBeGreaterThan(0);
  const before = await geometry();
  expect(before.peak).toBeCloseTo(1, 3);
  for (let i = 0; i < 4; i++)
    await page
      .getByRole("button", { name: "Zoom in timeline", exact: true })
      .click();
  await expect.poll(async () => (await geometry()).width).toBeGreaterThan(700);
  // SVG layout changes before ResizeObserver delivers its width. Wait for
  // the rendered detail, not only the enlarged DOM box.
  await expect
    .poll(async () => {
      const g = await geometry();
      return g.width / g.bins;
    })
    .toBeLessThanOrEqual(1.01);
  const after = await geometry();
  expect(after.bins).toBeGreaterThan(before.bins * 4);
  expect(after.width / after.bins).toBeLessThanOrEqual(1.01);
  expect(after.peak).toBeCloseTo(1, 3);
  await page.keyboard.press("c");
  const clip = (await page.locator(".timeline-clip").boundingBox())!;
  await page.mouse.click(clip.x + 180, clip.y + clip.height / 2);
  await expect(page.locator(".timeline-clip")).toHaveCount(2);
  const left = page.locator(".timeline-clip").first().locator(".waveform path");
  const right = page.locator(".timeline-clip").last().locator(".waveform path");
  await expect(left).not.toHaveAttribute(
    "d",
    (await right.getAttribute("d")) ?? "",
  );
  await page.screenshot({
    path: path.resolve("validation/timeline-waveform-max-zoom.png"),
  });
});
