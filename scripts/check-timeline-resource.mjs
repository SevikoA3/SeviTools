import { chromium, expect } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import path from "node:path";

// The highest integer rate accepted for a 180s stereo source, including the
// decoder's 0.1s allocation reserve, under the existing 96 MiB PCM guard.
const seconds = 180;
const rate = Math.floor((96 * 1024 * 1024) / 8 / (seconds + 0.1));
const frames = rate * seconds;
const source = Buffer.alloc(44 + frames * 4);
source.write("RIFF");
source.writeUInt32LE(source.length - 8, 4);
source.write("WAVEfmt ", 8);
source.writeUInt32LE(16, 16);
source.writeUInt16LE(1, 20);
source.writeUInt16LE(2, 22);
source.writeUInt32LE(rate, 24);
source.writeUInt32LE(rate * 4, 28);
source.writeUInt16LE(4, 32);
source.writeUInt16LE(16, 34);
source.write("data", 36);
source.writeUInt32LE(frames * 4, 40);
// All other samples are silent. These edge transients must survive the
// full-source view, 24 source windows, and maximum zoom in both channels.
source.writeInt16LE(32767, 44);
source.writeInt16LE(16384, 44 + (frames - 1) * 4 + 2);
const sourcePath = path.resolve("validation/timeline-pcm-boundary.wav");
await writeFile(sourcePath, source);

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  await page.addInitScript(() => {
    window.timelineLongTasks = [];
    new PerformanceObserver((list) => {
      window.timelineLongTasks.push(
        ...list
          .getEntries()
          .map(({ startTime, duration }) => ({ startTime, duration })),
      );
    }).observe({ type: "longtask", buffered: true });
  });
  await page.goto("http://127.0.0.1:4174/#audio");
  const start = performance.now();
  await page.locator("input[type=file]").setInputFiles(sourcePath);
  await expect(page.locator(".editor-status")).toContainText("is ready.");
  const waveforms = page.locator(".timeline-clip .waveform");
  await expect(waveforms).toHaveCount(1);
  await expect(waveforms.locator("path")).toHaveAttribute("d", /L/);
  const firstImportMs = performance.now() - start;
  const zoomStart = performance.now();
  for (let i = 0; i < 4; i++) {
    await page
      .getByRole("button", { name: "Zoom in timeline", exact: true })
      .click();
  }
  await expect(
    page.getByRole("button", { name: "Zoom in timeline", exact: true }),
  ).toBeDisabled();
  await expect(page.locator(".timeline-clip")).toHaveCSS("width", "32400px");
  await expect
    .poll(() =>
      waveforms.evaluate((svg) =>
        Math.abs(
          svg.getBoundingClientRect().width -
            Number(svg.getAttribute("viewBox").split(" ")[2]),
        ),
      ),
    )
    .toBeLessThanOrEqual(1);
  const maximumZoomMs = performance.now() - zoomStart;
  await page.keyboard.press("c");
  const cutStart = performance.now();
  for (let i = 1; i < 24; i++) {
    const time = i * 7.5;
    await page.locator(".timeline-scroll").evaluate((el, time) => {
      el.scrollLeft = 128 + time * 180 - 240;
    }, time);
    const ruler = await page.locator(".timeline-ruler").boundingBox();
    const clip = await page.locator(".timeline-clip").last().boundingBox();
    await page.mouse.click(ruler.x + time * 180, clip.y + 22);
    await expect(page.locator(".timeline-clip")).toHaveCount(i + 1);
  }
  await expect
    .poll(() =>
      waveforms.evaluateAll((svgs) =>
        svgs.every(
          (svg) =>
            Math.abs(
              svg.getBoundingClientRect().width -
                Number(svg.getAttribute("viewBox").split(" ")[2]),
            ) <= 1,
        ),
      ),
    )
    .toBe(true);
  const cutAndRenderMs = performance.now() - cutStart;
  const envelopes = await waveforms.evaluateAll((svgs) =>
    svgs.map((svg) => {
      const points = [
        ...svg
          .querySelector("path")
          .getAttribute("d")
          .matchAll(/L[\d.]+,([\d.-]+)/g),
      ];
      const bins = points.length / 2;
      return {
        width: svg.getBoundingClientRect().width,
        bins,
        peak: Math.max(
          ...points.slice(0, bins).map((point) => (40 - Number(point[1])) / 36),
        ),
      };
    }),
  );
  expect(envelopes).toHaveLength(24);
  expect(envelopes[0].peak).toBeCloseTo(1, 3);
  expect(envelopes[23].peak).toBeCloseTo(0.5, 3);
  for (const envelope of envelopes.slice(1, 23)) expect(envelope.peak).toBe(0);
  for (const envelope of envelopes) {
    expect(envelope.width / envelope.bins).toBeLessThanOrEqual(1.01);
  }
  const report = {
    seconds,
    rate,
    channels: 2,
    sourceBytes: source.length,
    allocatedPCMBytes: Math.ceil((seconds + 0.1) * rate) * 8,
    maximumZoom: "500% (180 CSS px/s)",
    clips: envelopes.length,
    firstImportMs,
    maximumZoomMs,
    cutAndRenderMs,
    totalBins: envelopes.reduce((sum, envelope) => sum + envelope.bins, 0),
    edgePeaks: [envelopes[0].peak, envelopes[23].peak],
    maximumLongTaskMs: await page.evaluate(() =>
      Math.max(0, ...window.timelineLongTasks.map((task) => task.duration)),
    ),
    limits:
      "Fresh Chromium process, production import/defaults, then maximum zoom and clip count. Long tasks are renderer observations, not total-process peak memory or physical-device evidence.",
  };
  const output = path.resolve("validation/timeline-waveform-resource.json");
  await writeFile(output, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
