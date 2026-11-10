import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { writeFileSync } from "node:fs";

function sourceVideo() {
  return execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=red:s=160x90:r=30:d=1[r];color=yellow:s=160x90:r=30:d=1[y];color=lime:s=160x90:r=30:d=1[g];color=blue:s=160x90:r=30:d=1[b];[r][y][g][b]concat=n=4:v=1:a=0",
      "-f",
      "lavfi",
      "-i",
      "aevalsrc=0.2*sin(2*PI*(220*t+82.5*t*t)):s=48000:d=4",
      "-vf",
      "scale=out_color_matrix=bt709",
      "-colorspace",
      "bt709",
      "-color_primaries",
      "bt709",
      "-color_trc",
      "bt709",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-c:a",
      "aac",
      "-movflags",
      "frag_keyframe+empty_moov",
      "-f",
      "mp4",
      "pipe:1",
    ],
    { maxBuffer: 8 * 1024 * 1024 },
  );
}
async function seek(page: Page, t: number) {
  await page.getByLabel("Playhead (HH:MM:SS)").fill(String(t));
  await page.getByLabel("Playhead (HH:MM:SS)").blur();
}
async function pixel(page: Page) {
  return page
    .locator(".canvas-frame canvas")
    .evaluate((c: HTMLCanvasElement) =>
      [
        ...c.getContext("2d")!.getImageData(c.width / 2, c.height / 2, 1, 1)
          .data,
      ].slice(0, 3),
    );
}
function outputPixel(file: string, t: number) {
  return [
    ...execFileSync("ffmpeg", [
      "-v",
      "error",
      "-ss",
      String(t),
      "-i",
      file,
      "-frames:v",
      "1",
      "-vf",
      "scale=1:1",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      "pipe:1",
    ]),
  ];
}
function colorId(got: readonly number[]) {
  const palette = [
    [255, 0, 0],
    [255, 255, 0],
    [0, 255, 0],
    [0, 0, 255],
  ];
  const errors = palette.map((want) =>
    got.reduce((sum, v, i) => sum + (v - want[i]) ** 2, 0),
  );
  return errors.indexOf(Math.min(...errors));
}
async function expectColor(page: Page, want: readonly number[]) {
  await expect
    .poll(async () => {
      return colorId(await pixel(page));
    })
    .toBe(colorId(want));
}
test("trimmed reverse preserves linked audio, preview, export, history and local restore", async ({
  page,
}) => {
  const source = sourceVideo();
  await page.goto("/#video");
  await page.locator("input[type=file]").setInputFiles({
    name: "colors.mp4",
    mimeType: "video/mp4",
    buffer: source,
  });
  const reverse = page.getByRole("button", {
    name: "Reverse video",
    exact: true,
  });
  await expect(reverse).toBeVisible();
  for (const [label, value] of [
    ["Source in (s)", "0.5"],
    ["Source out (s)", "3.5"],
  ]) {
    await page.getByLabel(label, { exact: true }).fill(value);
    await page.getByLabel(label, { exact: true }).blur();
  }
  await reverse.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".editor-status")).toContainText("Video reversed", {
    timeout: 30000,
  });
  await expect(page.getByLabel("Source in (s)", { exact: true })).toHaveValue(
    "0",
  );
  await expect(page.getByLabel("Source out (s)", { exact: true })).toHaveValue(
    "3",
  );
  await expectColor(page, [0, 0, 255]);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expectColor(page, [255, 0, 0]);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expectColor(page, [0, 0, 255]);
  for (const [t, want] of [
    [0.2, [0, 0, 254]],
    [0.8, [0, 255, 0]],
    [1.8, [253, 253, 0]],
    [2.8, [253, 0, 0]],
  ] as const) {
    await seek(page, t);
    await expectColor(page, want);
  }
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await expect(page.locator(".editor-status")).toContainText("saved");
  await page.reload();
  await page
    .getByRole("button", { name: "Restore project", exact: true })
    .click();
  await expect(reverse).toBeVisible();
  await seek(page, 0.2);
  await expectColor(page, [0, 0, 255]);
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await page.getByLabel("Export format", { exact: true }).selectOption("webm");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const file = (await (await download).path())!;
  await (await download).saveAs(path.resolve("validation/reverse-linked.webm"));
  writeFileSync(path.resolve("validation/reverse-source.mp4"), source);
  const probe = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration:stream=codec_type,width,height",
        "-of",
        "json",
        file,
      ],
      { encoding: "utf8" },
    ),
  );
  expect(Number(probe.format.duration)).toBeCloseTo(3, 1);
  expect(
    probe.streams.map((s: { codec_type: string }) => s.codec_type),
  ).toEqual(["video", "audio"]);
  for (const [t, want] of [
    [0.2, [0, 0, 254]],
    [0.8, [0, 255, 0]],
    [1.8, [253, 253, 0]],
    [2.8, [253, 0, 0]],
  ] as const) {
    expect(colorId(outputPixel(file, t))).toBe(colorId(want));
  }
  const audio = execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-i",
      file,
      "-vn",
      "-ac",
      "1",
      "-ar",
      "48000",
      "-f",
      "f32le",
      "pipe:1",
    ],
    { maxBuffer: 2 * 1024 * 1024 },
  );
  const reference = execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-i",
      "pipe:0",
      "-vn",
      "-af",
      "atrim=start=0.5:end=3.5,areverse",
      "-ac",
      "1",
      "-ar",
      "48000",
      "-f",
      "f32le",
      "pipe:1",
    ],
    { input: source, maxBuffer: 2 * 1024 * 1024 },
  );
  writeFileSync(path.resolve("validation/reverse-audio.f32"), audio);
  writeFileSync(path.resolve("validation/reverse-reference.f32"), reference);
  const a = new Float32Array(
      audio.buffer,
      audio.byteOffset,
      audio.byteLength / 4,
    ),
    b = new Float32Array(
      reference.buffer,
      reference.byteOffset,
      reference.byteLength / 4,
    );
  // Matroska timestamps have 1ms precision. Verify both waveform fidelity and
  // alignment within that precision, rather than requiring lossless Opus phase.
  let best = 0,
    bestLag = 0;
  for (let lag = -48; lag <= 48; lag++) {
    let xy = 0,
      xx = 0,
      yy = 0;
    for (let i = 4800; i < Math.min(a.length, b.length) - 4800; i++) {
      xy += a[i] * b[i - lag];
      xx += a[i] * a[i];
      yy += b[i - lag] * b[i - lag];
    }
    const correlation = xy / Math.sqrt(xx * yy);
    if (correlation > best) {
      best = correlation;
      bestLag = lag;
    }
  }
  console.log(
    `Reverse audio oracle: ${JSON.stringify({ correlation: best, offsetSamples: bestLag })}`,
  );
  expect(best).toBeGreaterThan(0.98);
  await page.getByRole("radio", { name: "Edit", exact: true }).click();
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (dark) => document.documentElement.classList.toggle("dark", dark),
      theme === "dark",
    );
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
      // Re-enter through a real Tab after each resize. Refocusing an already
      // focused button does not request native scroll-to-focus again.
      await page
        .getByRole("button", { name: "Unlink audio", exact: true })
        .focus();
      await page.keyboard.press("Tab");
      await expect(reverse).toBeFocused();
      await expect
        .poll(() =>
          reverse.evaluate((button) => {
            const target = button.getBoundingClientRect();
            const region = button
              .closest(".inspector-scroll")!
              .getBoundingClientRect();
            return (
              target.top >= region.top - 1 && target.bottom <= region.bottom + 1
            );
          }),
        )
        .toBe(true);
      const bounds = await reverse.boundingBox();
      expect(bounds!.height).toBeGreaterThanOrEqual(44);
      expect(bounds!.width).toBeGreaterThanOrEqual(44);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      if (width === 320 || width === 1440) {
        await page.screenshot({
          path: path.resolve(`validation/reverse-${width}-${theme}.png`),
          fullPage: true,
        });
        await page.locator(".inspector-scroll").screenshot({
          path: path.resolve(
            `validation/reverse-inspector-${width}-${theme}.png`,
          ),
        });
      }
    }
  }
});

test("cancel and Worker failure leave the original clips intact and allow retry", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const Native = window.Worker;
    Object.defineProperty(window, "Worker", {
      value: class extends Native {
        constructor(url: string | URL, options?: WorkerOptions) {
          if (
            String(url).includes("video-reverse.worker") &&
            sessionStorage.getItem("reverse-fail") === "yes"
          )
            throw Error("Worker creation refused");
          super(url, options);
        }
      },
    });
  });
  await page.goto("/#video");
  await page.locator("input[type=file]").setInputFiles({
    name: "retry.mp4",
    mimeType: "video/mp4",
    buffer: sourceVideo(),
  });
  const reverse = page.getByRole("button", {
    name: "Reverse video",
    exact: true,
  });
  await expect(reverse).toBeVisible();
  await reverse.click();
  await expect(reverse).toBeDisabled();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.locator(".editor-status")).toContainText("cancelled");
  await expectColor(page, [255, 0, 0]);
  await expect(page.locator(".timeline-clip")).toHaveCount(2);
  await page.evaluate(() => sessionStorage.setItem("reverse-fail", "yes"));
  await reverse.click();
  await expect(page.locator(".editor-status")).toContainText(
    "Worker creation refused",
  );
  await expect(reverse).toBeEnabled();
  await expectColor(page, [255, 0, 0]);
  await page.evaluate(() => sessionStorage.removeItem("reverse-fail"));
  await page.context().setOffline(true);
  await reverse.click();
  await expect(page.locator(".editor-status")).toContainText("Video reversed");
  await expectColor(page, [0, 0, 255]);
});

test("unlinked source audio stays forward while a silent video reverses and can be split", async ({
  page,
}) => {
  await page.goto("/#video");
  await page.locator("input[type=file]").setInputFiles({
    name: "unlinked.mp4",
    mimeType: "video/mp4",
    buffer: sourceVideo(),
  });
  await page.getByRole("button", { name: "Unlink audio", exact: true }).click();
  await page
    .getByRole("button", { name: "Reverse video", exact: true })
    .click();
  await expect(page.locator(".editor-status")).toContainText(
    "unlinked audio is unchanged",
  );
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const file = (await (await download).path())!;
  const a = execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-i",
      file,
      "-vn",
      "-ac",
      "1",
      "-ar",
      "48000",
      "-f",
      "f32le",
      "pipe:1",
    ],
    { maxBuffer: 2 * 1024 * 1024 },
  );
  const samples = new Float32Array(a.buffer, a.byteOffset, a.byteLength / 4);
  // The original chirp rises. A reverse of this unrelated clip would fall.
  const crossings = (start: number) => {
    let count = 0;
    for (let i = start * 48000; i < (start + 0.2) * 48000; i++)
      if (samples[i] < 0 && samples[i + 1] >= 0) count++;
    return count;
  };
  expect(crossings(3)).toBeGreaterThan(crossings(0.2) * 2);
  await page.getByRole("radio", { name: "Edit", exact: true }).click();
  await seek(page, 2);
  await page
    .getByRole("button", { name: "Split at playhead", exact: true })
    .click();
  await expect(page.locator('.timeline-clip[data-kind="video"]')).toHaveCount(
    2,
  );
  await seek(page, 3.2);
  await expectColor(page, [255, 0, 0]);
  const silent = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "color=blue:s=160x90:r=30:d=0.15",
    "-an",
    "-c:v",
    "libx264",
    "-movflags",
    "frag_keyframe+empty_moov",
    "-f",
    "mp4",
    "pipe:1",
  ]);
  await page.locator("input[type=file]").setInputFiles({
    name: "silent.mp4",
    mimeType: "video/mp4",
    buffer: silent,
  });
  await page
    .getByRole("button", { name: "Reverse video", exact: true })
    .click();
  await expect(page.locator(".editor-status")).toContainText("Video reversed");
  await expect(page.locator('.timeline-clip[data-kind="audio"]')).toHaveCount(
    1,
  );
});
