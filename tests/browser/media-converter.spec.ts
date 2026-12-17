import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";
const fixtures = path.resolve("tests/fixtures");
test("converts a local MP4 to an available video format and hands it to video trim without uploads", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto("/#video-convert");
  const localOrigin = new URL(page.url()).origin;
  await expect(
    page.getByRole("heading", { name: "Video converter" }),
  ).toBeVisible();
  await page
    .getByLabel("Choose MP4 video")
    .setInputFiles(path.join(fixtures, "video.mp4"));
  const videoFormat = page.getByLabel("Video output format");
  await expect(videoFormat).toBeVisible();
  await expect
    .poll(() => videoFormat.locator("option").count())
    .toBeGreaterThan(0);
  const h264Aac = videoFormat.locator('option[value="mp4-avc-aac"]');
  await expect(h264Aac).toHaveCount(1);
  await videoFormat.selectOption("mp4-avc-aac");
  await page.getByRole("button", { name: "Convert video" }).click();
  await expect(
    page.getByRole("button", { name: "Download converted video" }),
  ).toBeVisible({ timeout: 120_000 });
  const result = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download converted video" }).click();
  const file = await result;
  const metadata = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration:stream=codec_type,codec_name",
        "-of",
        "json",
        (await file.path())!,
      ],
      { encoding: "utf8" },
    ),
  );
  expect(Number(metadata.format.duration)).toBeGreaterThan(17.9);
  expect(metadata.streams).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ codec_type: "video", codec_name: "h264" }),
    ]),
  );
  expect(metadata.streams).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ codec_type: "audio", codec_name: "aac" }),
    ]),
  );
  await page.getByRole("button", { name: "Trim converted video" }).click();
  await expect(page).toHaveURL(/#trim-video$/);
  await expect(
    page.getByRole("heading", { name: "Trim video", exact: true }),
  ).toBeVisible();
  const sourceOut = page.getByLabel("End time (s)", { exact: true });
  const trim = page.getByRole("button", { name: "Trim video", exact: true });
  await sourceOut.fill("0");
  await sourceOut.blur();
  await expect(trim).toBeDisabled();
  await expect(trim).toHaveAccessibleDescription("End time must be later than the start time.");
  await expect(page.getByText("Choose an output format.", { exact: true })).toHaveCount(0);
  await sourceOut.fill("2");
  await sourceOut.blur();
  await trim.click();
  const trimmed = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download trimmed video", exact: true })
    .click();
  const trimmedFile = await trimmed;
  const duration = Number(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "csv=p=0",
        (await trimmedFile.path())!,
      ],
      { encoding: "utf8" },
    ),
  );
  expect(duration).toBeGreaterThanOrEqual(2);
  expect(duration).toBeLessThan(2.1);
  expect(
    requests.filter(
      (url) => !url.startsWith("blob:") && new URL(url).origin !== localOrigin,
    ),
  ).toEqual([]);
});

test("extracts audio from local MP4 and opens the standalone audio trimmer", async ({
  page,
}) => {
  await page.goto("/#extract-audio");
  await page
    .getByLabel("Choose MP4 video")
    .setInputFiles(path.join(fixtures, "video.mp4"));
  const audioFormat = page.getByLabel("Audio output format");
  await expect(audioFormat).toBeVisible();
  await expect
    .poll(() => audioFormat.locator("option").count())
    .toBeGreaterThan(0);
  await audioFormat.selectOption({ index: 0 });
  await page.getByRole("button", { name: "Extract audio" }).click();
  await expect(
    page.getByRole("button", { name: "Download extracted audio" }),
  ).toBeVisible({ timeout: 120_000 });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download extracted audio" }).click();
  const file = await download;
  const metadata = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration:stream=codec_type",
        "-of",
        "json",
        (await file.path())!,
      ],
      { encoding: "utf8" },
    ),
  );
  expect(Number(metadata.format.duration)).toBeGreaterThan(17.9);
  expect(metadata.streams).toEqual([
    expect.objectContaining({ codec_type: "audio" }),
  ]);
  await page.getByRole("button", { name: "Trim extracted audio" }).click();
  await expect(page).toHaveURL(/#trim-audio$/);
  await expect(page.locator(".timeline")).toHaveCount(0);
  await page.getByLabel("Start time (s)", { exact: true }).fill("1");
  await page.getByLabel("Start time (s)", { exact: true }).blur();
  await page.getByLabel("End time (s)", { exact: true }).fill("3");
  await page.getByLabel("End time (s)", { exact: true }).blur();
  await page.getByRole("button", { name: "Trim audio", exact: true }).click();
  const trimmed = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download WAV", exact: true }).click();
  const duration = Number(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "csv=p=0",
        (await (await trimmed).path())!,
      ],
      { encoding: "utf8" },
    ),
  );
  expect(duration).toBeCloseTo(2, 2);
});

test("audio extraction explains a silent source and offers replacement beside it", async ({ page }, testInfo) => {
  const silent = testInfo.outputPath("Silent source.mp4");
  execFileSync("ffmpeg", [
    "-v", "error", "-i", path.join(fixtures, "video.mp4"), "-t", "1",
    "-map", "0:v:0", "-c:v", "copy", silent,
  ]);
  await page.goto("/#extract-audio");
  await page.getByLabel("Choose MP4 video").setInputFiles(silent);
  const source = page.getByRole("group", { name: "Audio output" });
  const extract = source.getByRole("button", { name: "Extract audio", exact: true });
  await expect(source.getByText("Silent source.mp4", { exact: true })).toBeVisible();
  await expect(extract).toBeDisabled();
  await expect(extract).toHaveAccessibleDescription("This video has no audio track.");
  await expect(source.getByLabel("Audio output format")).toHaveCount(0);

  const picker = page.waitForEvent("filechooser");
  await source.getByRole("button", { name: "Replace video" }).click();
  await (await picker).setFiles(path.join(fixtures, "video.mp4"));
  await expect(source.getByLabel("Audio output format")).toBeEnabled();
  await expect(extract).toBeEnabled();
});

test("rejects non-video input with a clear recoverable error", async ({
  page,
}) => {
  await page.goto("/#video-convert");
  await page
    .getByLabel("Choose MP4 video")
    .setInputFiles(path.join(fixtures, "voice.wav"));
  await expect(page.locator(".editor-status.error")).toContainText(
    /video track|MP4/i,
  );
  await expect(
    page.getByRole("button", { name: "Convert video", exact: true }),
  ).toHaveCount(0);
});

test("settings stay locked during conversion; cancellation can retry without losing the source", async ({
  page,
}) => {
  await page.goto("/#video-convert");
  await page
    .getByLabel("Choose MP4 video")
    .setInputFiles(path.join(fixtures, "video.mp4"));
  await expect(page.getByLabel("Video output format")).toBeVisible();
  await page
    .getByRole("button", { name: "Convert video", exact: true })
    .click();
  await expect(page.getByLabel("Video output format")).toBeDisabled();
  await page
    .getByRole("button", { name: "Cancel conversion", exact: true })
    .click();
  await expect(page.locator(".editor-status")).toContainText(/cancelled/i);
  await expect(page.getByLabel("Video output format")).toBeEnabled();
  await page
    .getByRole("button", { name: "Convert video", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Download converted video" }),
  ).toBeVisible();
});

test("every offered format produces readable media with the required tracks", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const buffer = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-i",
    path.join(fixtures, "video.mp4"),
    "-t",
    "1",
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
  ]);
  const results: string[] = [];
  for (const track of ["video", "audio"]) {
    if (track === "audio") page.once("dialog", (dialog) => dialog.accept());
    await page.goto(track === "video" ? "/#video-convert" : "/#extract-audio");
    await page
      .getByLabel("Choose MP4 video")
      .setInputFiles({ name: "short.mp4", mimeType: "video/mp4", buffer });
    const select = page.getByLabel(
      track === "video" ? "Video output format" : "Audio output format",
    );
    await expect(select).toBeVisible();
    const ids = await select
      .locator("option")
      .evaluateAll((options) =>
        options.map((option) => (option as HTMLOptionElement).value),
      );
    for (const id of ids) {
      await select.selectOption(id);
      await page
        .getByRole("button", {
          name: track === "video" ? "Convert video" : "Extract audio",
          exact: true,
        })
        .click();
      const button = page.getByRole("button", {
        name:
          track === "video"
            ? "Download converted video"
            : "Download extracted audio",
        exact: true,
      });
      await expect(button).toBeVisible({ timeout: 15_000 });
      const pending = page.waitForEvent("download");
      await button.click();
      const output = (await (await pending).path())!;
      const metadata = JSON.parse(
        execFileSync(
          "ffprobe",
          [
            "-v",
            "error",
            "-show_entries",
            "format=duration:stream=codec_type,width,height",
            "-of",
            "json",
            output,
          ],
          { encoding: "utf8" },
        ),
      );
      expect(
        metadata.streams.filter(
          (stream: { codec_type: string }) => stream.codec_type === "audio",
        ),
      ).toHaveLength(1);
      const videos = metadata.streams.filter(
        (stream: { codec_type: string }) => stream.codec_type === "video",
      );
      expect(videos).toHaveLength(track === "video" ? 1 : 0);
      if (track === "video")
        expect(videos[0]).toMatchObject({ width: 320, height: 180 });
      expect(Number(metadata.format.duration)).toBeGreaterThan(0.95);
      expect(Number(metadata.format.duration)).toBeLessThan(1.2);
      execFileSync("ffmpeg", ["-v", "error", "-i", output, "-f", "null", "-"]);
      results.push(id);
    }
  }
  console.log(`verified converter formats: ${results.join(", ")}`);
});

test("worker startup failures stay recoverable for probe and conversion", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    window.Worker = class extends NativeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        if (
          (window as Window & { failWorker?: boolean }).failWorker &&
          String(url).includes("media-converter.worker")
        )
          throw new Error("Local converter Worker unavailable. Retry.");
        super(url, options);
      }
    };
  });
  await page.goto("/#video-convert");
  await page.evaluate(() => {
    (window as Window & { failWorker?: boolean }).failWorker = true;
  });
  await page
    .getByLabel("Choose MP4 video")
    .setInputFiles(path.join(fixtures, "video.mp4"));
  await expect(page.locator(".editor-status.error")).toContainText(
    "Worker unavailable",
  );
  await page.evaluate(() => {
    (window as Window & { failWorker?: boolean }).failWorker = false;
  });
  await page
    .getByLabel("Choose MP4 video")
    .setInputFiles(path.join(fixtures, "video.mp4"));
  await expect(page.getByLabel("Video output format")).toBeVisible();
  await page.evaluate(() => {
    (window as Window & { failWorker?: boolean }).failWorker = true;
  });
  await page
    .getByRole("button", { name: "Convert video", exact: true })
    .click();
  await expect(page.locator(".editor-status.error")).toContainText(
    "Worker unavailable",
  );
  await expect(page.getByLabel("Video output format")).toBeEnabled();
});

test("catalog discovery, narrow layouts, and keyboard conversion work in both themes", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Video converter/ }).click();
  await expect(page).toHaveURL(/#video-convert$/);
  await page.getByLabel("Choose MP4 video").setInputFiles({
    name: `${"long-local-name-".repeat(15)}.mp4`,
    mimeType: "video/mp4",
    buffer: execFileSync("ffmpeg", [
      "-v",
      "error",
      "-i",
      path.join(fixtures, "video.mp4"),
      "-t",
      "1",
      "-c",
      "copy",
      "-movflags",
      "frag_keyframe+empty_moov",
      "-f",
      "mp4",
      "pipe:1",
    ]),
  });
  await expect(page.getByLabel("Video output format")).toBeVisible();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const dark of [false, true]) {
      await page.evaluate(
        (dark) => document.documentElement.classList.toggle("dark", dark),
        dark,
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
      ).toBeLessThanOrEqual(1);
      await expect(
        page.getByRole("button", { name: "Back to tools", exact: true }),
      ).toBeVisible();
      const controls = await page
        .locator(
          ".media-converter button:not([hidden]), .media-converter select",
        )
        .evaluateAll((elements) =>
          elements
            .filter((element) => element.getBoundingClientRect().width > 0)
            .map((element) => element.getBoundingClientRect().height),
        );
      for (const height of controls) expect(height).toBeGreaterThanOrEqual(44);
    }
  }
  await page.getByLabel("Video output format").focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Convert video", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "Download converted video", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: path.resolve("validation/media-converter-desktop-dark.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.screenshot({
    path: path.resolve("validation/media-converter-mobile-dark.png"),
    fullPage: true,
  });
});

test("silent sources convert without inventing an audio track", async ({
  page,
}) => {
  const buffer = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-i",
    path.join(fixtures, "video.mp4"),
    "-t",
    "1",
    "-an",
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-movflags",
    "frag_keyframe+empty_moov",
    "-f",
    "mp4",
    "pipe:1",
  ]);
  await page.goto("/#video-convert");
  await page
    .getByLabel("Choose MP4 video")
    .setInputFiles({ name: "silent.mp4", mimeType: "video/mp4", buffer });
  await expect(page.getByLabel("Video output format")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Extract audio", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Convert video", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Download converted video", exact: true }),
  ).toBeVisible();
  const pending = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download converted video", exact: true })
    .click();
  const metadata = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "stream=codec_type",
        "-of",
        "json",
        (await (await pending).path())!,
      ],
      { encoding: "utf8" },
    ),
  );
  expect(metadata.streams).toEqual([
    expect.objectContaining({ codec_type: "video" }),
  ]);
});

test("oversized, overlong, and corrupt sources fail without enabling conversion", async ({
  page,
}) => {
  await page.goto("/#video-convert");
  const cases = [
    {
      name: "overlong.mp4",
      buffer: execFileSync("ffmpeg", [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=s=16x16:r=1:d=181",
        "-an",
        "-c:v",
        "libx264",
        "-movflags",
        "frag_keyframe+empty_moov",
        "-f",
        "mp4",
        "pipe:1",
      ]),
      message: /180 seconds/,
    },
    {
      name: "large.mp4",
      buffer: execFileSync("ffmpeg", [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=s=1922x1080:r=1:d=1",
        "-an",
        "-c:v",
        "libx264",
        "-movflags",
        "frag_keyframe+empty_moov",
        "-f",
        "mp4",
        "pipe:1",
      ]),
      message: /1920/,
    },
    {
      name: "broken.mp4",
      buffer: Buffer.from("not a video"),
      message: /format|read|invalid/i,
    },
  ];
  for (const item of cases) {
    await page
      .getByLabel("Choose MP4 video")
      .setInputFiles({ ...item, mimeType: "video/mp4" });
    await expect(page.locator(".editor-status.error")).toContainText(
      item.message,
    );
    await expect(
      page.getByRole("button", { name: "Convert video", exact: true }),
    ).toHaveCount(0);
  }
});

test("offline conversion and protected navigation preserve results until leaving is confirmed", async ({
  page,
  context,
}) => {
  await page.goto("/#extract-audio");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page
    .getByLabel("Choose MP4 video")
    .setInputFiles(path.join(fixtures, "video.mp4"));
  await expect(page.getByLabel("Audio output format")).toBeVisible();
  await page
    .getByRole("button", { name: "Extract audio", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Download extracted audio", exact: true }),
  ).toBeVisible();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page
    .getByRole("button", { name: "Back to tools", exact: true })
    .click();
  await expect(page).toHaveURL(/#extract-audio$/);
  await expect(
    page.getByRole("button", { name: "Download extracted audio", exact: true }),
  ).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Back to tools", exact: true })
    .click();
  await expect(page).toHaveURL(/#home$/);
  await expect(
    page.getByRole("heading", { name: "Tools for your media." }),
  ).toBeVisible();
});
