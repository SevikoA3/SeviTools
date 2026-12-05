import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { expect, test, type Page, type TestInfo } from "@playwright/test";

const videoTools = [
  ["video-compress", "Video compressor"],
  ["video-resize", "Video resizer"],
  ["video-crop", "Crop video"],
  ["video-rotate", "Rotate video"],
  ["video-flip", "Flip video"],
  ["video-split", "Split video"],
  ["video-merge", "Merge videos"],
  ["video-gif", "Video to GIF"],
  ["video-metadata", "Video metadata inspector"],
  ["video-remove-metadata", "Remove video metadata"],
  ["video-speed", "Change video speed"],
] as const;

type OutputProbe = {
  streams: {
    codec_name: string;
    codec_type: string;
    width?: number;
    height?: number;
  }[];
  format: {
    duration?: string;
    format_name?: string;
    tags?: Record<string, string>;
  };
};

type SavedOutput = { probe: OutputProbe; outputPath: string };
type ExportCase = {
  route: string;
  action: string;
  configure?: (page: Page) => Promise<void>;
  expectedFiles?: number;
  verify?: (probe: OutputProbe, outputPath: string) => void;
};

let fixture: string;
const outputChecks: {
  route: string;
  file: string;
  bytes: number;
  probe: OutputProbe;
}[] = [];

test.beforeAll(async ({}, testInfo) => {
  fixture = testInfo.outputPath("video-tools-input.mp4");
  mkdirSync(dirname(fixture), { recursive: true });
  execFileSync("ffmpeg", [
    "-y",
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=160x90:rate=12:duration=1.5",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:sample_rate=48000:duration=1.5",
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-metadata",
    "title=SeviTools browser validation",
    "-movflags",
    "+faststart",
    fixture,
  ]);
});

test.afterAll(() => {
  mkdirSync("validation", { recursive: true });
  writeFileSync(
    "validation/video-tool-export-checks.json",
    JSON.stringify(outputChecks, null, 2) + String.fromCharCode(10),
  );
});

function probeOutput(path: string): OutputProbe {
  return JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "stream=codec_name,codec_type,width,height:format=format_name,duration:format_tags=title",
        "-of",
        "json",
        path,
      ],
      { encoding: "utf8" },
    ),
  ) as OutputProbe;
}

async function openTool(page: Page, route: string, merge = false) {
  await page.goto("/#" + route);
  const input = page.getByLabel(
    merge ? "Choose local video files" : "Choose local video",
  );
  if (merge) {
    const buffer = readFileSync(fixture);
    await input.setInputFiles([
      { name: "first.mp4", mimeType: "video/mp4", buffer },
      { name: "second.mp4", mimeType: "video/mp4", buffer },
    ]);
  } else {
    await input.setInputFiles(fixture);
  }
}

async function saveOutputs(page: Page, testInfo: TestInfo, route: string) {
  const buttons = page.getByRole("button", { name: "Download", exact: true });
  const saved: SavedOutput[] = [];
  for (let index = 0; index < (await buttons.count()); index++) {
    const downloadReady = page.waitForEvent("download");
    await buttons.nth(index).click();
    const file = await downloadReady;
    const outputPath = testInfo.outputPath(file.suggestedFilename());
    await file.saveAs(outputPath);
    const probe = probeOutput(outputPath);
    outputChecks.push({
      route,
      file: file.suggestedFilename(),
      bytes: statSync(outputPath).size,
      probe,
    });
    saved.push({ probe, outputPath });
  }
  return saved;
}

test("video utilities have separate, reloadable tool pages", async ({
  page,
}) => {
  for (const [route, title] of videoTools) {
    await page.goto("/#" + route);
    await expect(page).toHaveURL(new RegExp("#" + route + "$"));
    await expect(
      page.getByRole("heading", { level: 1, name: title, exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel(/Choose local video/i)).toBeAttached();
    await expect(page).toHaveTitle(title + " · SeviTools");
  }
});

test("crop exposes pixel controls and stays inside the mobile viewport", async ({
  page,
}) => {
  await page.goto("/#video-crop");
  await page
    .getByLabel("Choose local video")
    .setInputFiles("tests/fixtures/video.mp4");
  await expect(page.getByLabel("Crop left (px)")).toBeVisible();
  await expect(page.getByLabel("Crop top (px)")).toBeVisible();
  await expect(page.getByLabel("Crop width (px)")).toBeVisible();
  await expect(page.getByLabel("Crop height (px)")).toBeVisible();
  await expect(page.getByLabel("Crop aspect ratio")).toBeVisible();
  await page.getByLabel("Crop aspect ratio").selectOption("1:1");
  const width = Number(await page.getByLabel("Crop width (px)").inputValue());
  const height = Number(await page.getByLabel("Crop height (px)").inputValue());
  expect(width).toBe(height);

  mkdirSync("validation", { recursive: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({
    path: "validation/video-tools-crop-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).resolves.toBe(true);
  await page.screenshot({
    path: "validation/video-tools-crop-mobile.png",
    fullPage: true,
  });
  const button = await page
    .getByRole("button", { name: "Process video" })
    .boundingBox();
  expect(button?.height).toBeGreaterThanOrEqual(44);
});

test("metadata inspector reads local tags and technical properties", async ({
  page,
}) => {
  await openTool(page, "video-metadata");
  await expect(page.getByText("SeviTools browser validation")).toBeVisible();
  await expect(page.getByText("160 × 90", { exact: true })).toBeVisible();
  await expect(page.getByText("Video codec", { exact: true })).toBeVisible();
});

test("video resizer processes the displayed source dimensions by default", async ({
  page,
}, testInfo) => {
  await openTool(page, "video-resize");
  await expect(page.getByLabel("Maximum width (px)")).toHaveValue("160");
  await expect(page.getByLabel("Maximum height (px)")).toHaveValue("90");
  await page.getByRole("button", { name: "Process video" }).click();
  await expect(page.locator(".video-tool-results")).toBeVisible({
    timeout: 5000,
  });

  const [output] = await saveOutputs(page, testInfo, "video-resize-default");
  expect(
    output.probe.streams.find((stream) => stream.codec_type === "video"),
  ).toMatchObject({ width: 160, height: 90 });
});

test("video compressor honors the displayed default size limit", async ({
  page,
}, testInfo) => {
  const inputPath = testInfo.outputPath("video-compress-default-input.mp4");
  mkdirSync(dirname(inputPath), { recursive: true });
  execFileSync("ffmpeg", [
    "-y",
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=1920x1080:rate=30:duration=45",
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-crf",
    "28",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    inputPath,
  ]);

  await page.goto("/#video-compress");
  await page.getByLabel("Choose local video").setInputFiles(inputPath);
  await expect(page.getByLabel("Target size (MiB)")).toHaveValue("10");
  await page.getByRole("button", { name: "Process video" }).click();
  const results = page.locator(".video-tool-results");
  const targetError = page.getByText(
    "The output exceeded the selected target size. Choose a larger target or shorter video.",
    { exact: true },
  );
  await expect(results.or(targetError)).toBeVisible({
    timeout: 90000,
  });

  if (await results.isVisible()) {
    const [output] = await saveOutputs(
      page,
      testInfo,
      "video-compress-default",
    );
    expect(statSync(output.outputPath).size).toBeLessThanOrEqual(
      10 * 1024 * 1024,
    );
  }
});

test("video settings work with keyboard and touch in a narrow dark layout", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto("/#video-speed");
  await page.getByRole("button", { name: "Dark mode" }).click();
  await expect(page.getByRole("button", { name: "Light mode" })).toBeVisible();
  await page.getByLabel("Choose local video").setInputFiles(fixture);

  const speed = page.getByLabel("Playback speed");
  await speed.focus();
  await speed.press("End");
  expect(await speed.inputValue()).toBe("2");

  const process = page.getByRole("button", { name: "Process video" });
  await page.keyboard.press("Tab");
  await expect(process).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".video-tool-results")).toBeVisible({
    timeout: 90000,
  });

  for (const control of [
    page.getByRole("button", { name: "Choose file", exact: true }),
    speed,
    process,
  ]) {
    expect((await control.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  mkdirSync("validation", { recursive: true });
  await page.screenshot({
    path: "validation/video-tools-speed-dark-mobile.png",
    fullPage: true,
  });
});

test("video results expose a share-and-save file path when supported", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: (data?: ShareData) => Boolean(data?.files?.length),
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data: ShareData) => {
        const file = data.files?.[0];
        document.body.dataset.sharedFile = file
          ? [file.name, file.type, String(file.size)].join("|")
          : "missing";
      },
    });
  });
  await openTool(page, "video-resize");
  await page.getByRole("button", { name: "Process video" }).click();
  await expect(page.locator(".video-tool-results")).toBeVisible({
    timeout: 90000,
  });
  await page.getByRole("button", { name: "Share or save file" }).click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-shared-file",
    /^video-tools-input-resize\.mp4\|video\/mp4\|\d+$/,
  );
});

const exportCases: ExportCase[] = [
  {
    route: "video-compress",
    action: "Process video",
    configure: async (page) => {
      const field = page.getByLabel("Target size (MiB)");
      await field.fill("4");
      await field.press("Enter");
    },
    verify: (_probe, outputPath) =>
      expect(statSync(outputPath).size).toBeLessThanOrEqual(4 * 1024 * 1024),
  },
  {
    route: "video-resize",
    action: "Process video",
    configure: async (page) => {
      const width = page.getByLabel("Maximum width (px)");
      const height = page.getByLabel("Maximum height (px)");
      await width.fill("80");
      await width.press("Enter");
      await height.fill("60");
      await height.press("Enter");
    },
    verify: (probe) =>
      expect(
        probe.streams.find((stream) => stream.codec_type === "video"),
      ).toMatchObject({ width: 80, height: 44 }),
  },
  {
    route: "video-crop",
    action: "Process video",
    configure: async (page) => {
      await page.getByLabel("Crop aspect ratio").selectOption("1:1");
    },
    verify: (probe) =>
      expect(
        probe.streams.find((stream) => stream.codec_type === "video"),
      ).toMatchObject({ width: 90, height: 90 }),
  },
  {
    route: "video-rotate",
    action: "Process video",
    verify: (probe) =>
      expect(
        probe.streams.find((stream) => stream.codec_type === "video"),
      ).toMatchObject({ width: 90, height: 160 }),
  },
  {
    route: "video-flip",
    action: "Process video",
    verify: (probe) =>
      expect(
        probe.streams.find((stream) => stream.codec_type === "video"),
      ).toMatchObject({ width: 160, height: 90 }),
  },
  {
    route: "video-split",
    action: "Split video",
    expectedFiles: 3,
    configure: async (page) => {
      const field = page.getByLabel("Part duration (seconds)");
      await field.fill("0.5");
      await field.press("Enter");
    },
    verify: (probe) =>
      expect(Number(probe.format.duration)).toBeCloseTo(0.5, 1),
  },
  {
    route: "video-merge",
    action: "Merge videos",
    verify: (probe) =>
      expect(Number(probe.format.duration)).toBeGreaterThan(2.8),
  },
  {
    route: "video-gif",
    action: "Create GIF",
    configure: async (page) => {
      const field = page.getByLabel("GIF duration (seconds)");
      await field.fill("1.5");
      await field.press("Enter");
    },
    verify: (probe) => expect(probe.streams[0]?.codec_name).toBe("gif"),
  },
  {
    route: "video-remove-metadata",
    action: "Remove metadata",
    verify: (probe) => expect(probe.format.tags?.title).toBeUndefined(),
  },
  {
    route: "video-speed",
    action: "Process video",
    configure: async (page) => {
      await page.getByLabel("Playback speed").selectOption("2");
    },
    verify: (probe) =>
      expect(Number(probe.format.duration)).toBeCloseTo(0.75, 1),
  },
];

for (const item of exportCases) {
  test(item.route + " produces readable output", async ({ page }, testInfo) => {
    await openTool(page, item.route, item.route === "video-merge");
    await item.configure?.(page);
    await page.getByRole("button", { name: item.action, exact: true }).click();
    await expect(page.locator(".video-tool-results")).toBeVisible({
      timeout: 90000,
    });
    const buttons = page.getByRole("button", { name: "Download", exact: true });
    await expect(buttons.first()).toBeVisible();
    if (item.expectedFiles)
      await expect(
        page.locator(".video-tool-results .batch-result"),
      ).toHaveCount(item.expectedFiles);
    if (item.route === "video-gif")
      await expect(
        page.getByRole("img", { name: "Animated GIF preview" }),
      ).toBeVisible();

    const saved = await saveOutputs(page, testInfo, item.route);
    expect(saved.length).toBe(item.expectedFiles ?? 1);
    for (const output of saved) {
      const video = output.probe.streams.find(
        (stream) => stream.codec_type === "video",
      );
      expect(video).toBeDefined();
      expect(output.probe.format.duration).toBeTruthy();
      expect(["h264", "vp9", "gif"]).toContain(video?.codec_name);
      expect(statSync(output.outputPath).size).toBeLessThanOrEqual(
        48 * 1024 * 1024,
      );
      if (item.route !== "video-gif")
        expect(
          output.probe.streams.some((stream) => stream.codec_type === "audio"),
        ).toBe(true);
      item.verify?.(output.probe, output.outputPath);
    }
  });
}
