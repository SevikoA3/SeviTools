import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
const image = {
  name: "transparent.png",
  mimeType: "image/png",
  buffer: execFileSync("python3", [
    "-c",
    'from PIL import Image; import sys; im=Image.new("RGBA",(32,20),(0,0,0,0)); im.putpixel((16,10),(20,180,60,255)); im.save(sys.stdout.buffer,format="PNG")',
  ]),
};
test("image converter aligns its settings heading, fields and select chevrons", async ({
  page,
}) => {
  await page.goto("/#convert");
  const settings = page.getByRole("group", { name: "Conversion settings" });
  const format = settings.getByRole("combobox", {
    name: "File format",
    exact: true,
  });
  const background = settings.getByRole("combobox", {
    name: "Background",
    exact: true,
  });
  await expect(format).toBeDisabled();
  await page.getByLabel("Choose image", { exact: true }).setInputFiles(image);
  await expect(format).toBeEnabled();
  await format.focus();
  await format.press("ArrowDown");
  await expect(format).toHaveValue("image/jpeg");
  const geometry = await settings.evaluate((panel) => {
    const heading = panel.querySelector("legend")!.getBoundingClientRect();
    const group = panel.getBoundingClientRect();
    const selects = [...panel.querySelectorAll("select")];
    return {
      headingInset: heading.top - group.top,
      previewGap:
        group.top -
        panel.previousElementSibling!.getBoundingClientRect().bottom,
      leftEdges: selects.map(
        (select) => select.getBoundingClientRect().left - heading.left,
      ),
      chevrons: selects.map((select) => {
        const field = select.getBoundingClientRect();
        const icon = select
          .parentElement!.querySelector("svg")!
          .getBoundingClientRect();
        return {
          end: field.right - icon.right,
          center: (field.top + field.bottom - icon.top - icon.bottom) / 2,
        };
      }),
    };
  });
  expect(geometry.headingInset).toBeGreaterThanOrEqual(16);
  expect(geometry.previewGap).toBe(16);
  expect(geometry.leftEdges).toEqual([0, 0]);
  expect(geometry.chevrons).toEqual([
    { end: 12, center: 0 },
    { end: 12, center: 0 },
  ]);
  await page.screenshot({
    path: "validation/converter-spacing-desktop-light.png",
    animations: "disabled",
  });

  await page.setViewportSize({ width: 320, height: 770 });
  await page.getByRole("button", { name: "Dark mode" }).click();
  await expect(background).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  expect((await format.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({
    path: "validation/converter-spacing-mobile-dark.png",
    animations: "disabled",
    fullPage: true,
  });
});

const video = {
  name: "ordered.mp4",
  mimeType: "video/mp4",
  buffer: execFileSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "color=red:s=64x48:r=2:d=1[r];color=lime:s=64x48:r=2:d=1[g];color=blue:s=64x48:r=2:d=1[b];[r][g][b]concat=n=3:v=1:a=0",
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-g",
    "1",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "frag_keyframe+empty_moov",
    "-f",
    "mp4",
    "pipe:1",
  ]),
};
const decodedVideo = execFileSync(
  "ffmpeg",
  [
    "-v",
    "error",
    "-i",
    "pipe:0",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgb24",
    "pipe:1",
  ],
  { input: video.buffer },
);

function expectSourceColor(pixel: number[], frameIndex: number) {
  const offset = frameIndex * 64 * 48 * 3;
  const reference = decodedVideo.subarray(offset, offset + 3);
  expect(reference).toHaveLength(3);
  // Browser decoding and FFmpeg can choose different color matrices for this fixture.
  for (const [channel, component] of reference.entries())
    expect(Math.abs(pixel[channel] - component)).toBeLessThanOrEqual(48);
}
async function downloaded(page: Page, name: string) {
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name, exact: true }).click();
  return (await (await pending).path())!;
}
function inspect(file: string) {
  return JSON.parse(
    execFileSync(
      "python3",
      [
        "-c",
        'from PIL import Image; import json,sys; im=Image.open(sys.argv[1]); print(json.dumps([im.format,*im.size,list(im.convert("RGBA").getpixel((0,0)))]))',
        file,
      ],
      { encoding: "utf8" },
    ),
  );
}
test("standalone image converter copies eligible sources and encodes alpha and matte", async ({
  page,
}) => {
  await page.goto("/#convert");
  await expect(
    page.getByRole("heading", { name: "Image converter", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Download converted image", exact: true }),
  ).toBeDisabled();
  await expect(
    page.locator(".timeline, .inspector, .transform-box"),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Save project", exact: true }),
  ).toHaveCount(0);
  await page.getByLabel("Choose image", { exact: true }).setInputFiles(image);
  expect(
    await readFile(await downloaded(page, "Download converted image")),
  ).toEqual(image.buffer);
  await page
    .getByLabel("File format", { exact: true })
    .selectOption("image/webp");
  expect(inspect(await downloaded(page, "Download converted image"))).toEqual([
    "WEBP",
    32,
    20,
    [0, 0, 0, 0],
  ]);
  await page
    .getByLabel("File format", { exact: true })
    .selectOption("image/png");
  await page.getByLabel("Background", { exact: true }).selectOption("color");
  await page.getByLabel("Background color", { exact: true }).fill("#123456");
  expect(inspect(await downloaded(page, "Download converted image"))).toEqual([
    "PNG",
    32,
    20,
    [18, 52, 86, 255],
  ]);
  await page
    .getByLabel("File format", { exact: true })
    .selectOption("image/jpeg");
  const jpeg = inspect(await downloaded(page, "Download converted image"));
  expect(jpeg.slice(0, 3)).toEqual(["JPEG", 32, 20]);
  for (let i = 0; i < 3; i++)
    expect(Math.abs(jpeg[3][i] - [18, 52, 86][i])).toBeLessThanOrEqual(4);
});
test("image failure preserves previous source", async ({ page }) => {
  await page.goto("/#convert");
  await page.getByLabel("Choose image", { exact: true }).setInputFiles(image);
  await page.getByLabel("Choose image", { exact: true }).setInputFiles({
    name: "broken.png",
    mimeType: "image/png",
    buffer: Buffer.from("invalid"),
  });
  await expect(page.getByRole("status")).toContainText(
    /could not|readable|invalid/i,
  );
  expect(
    await readFile(await downloaded(page, "Download converted image")),
  ).toEqual(image.buffer);
});
test("standalone frame extraction selects source frames at or before exact and intermediate timestamps", async ({
  page,
}) => {
  await page.goto("/#frame");
  await expect(
    page.getByRole("heading", { name: "Extract frame", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Download frame", exact: true }),
  ).toBeDisabled();
  await expect(page.locator(".timeline, .inspector")).toHaveCount(0);
  await page.getByLabel("Choose video", { exact: true }).setInputFiles(video);
  for (const [time, frameIndex] of [
    [0, 0],
    [0.999, 1],
    [1, 2],
    [1.499, 2],
    [2, 4],
    [2.999, 5],
    [0.5, 1],
  ]) {
    const input = page.getByLabel("Timestamp (s)", { exact: true });
    await expect(input).toBeEnabled();
    await input.fill(String(time));
    await input.blur();
    for (const [mime, format] of [
      ["image/png", "PNG"],
      ["image/jpeg", "JPEG"],
    ]) {
      await expect(
        page.getByLabel("Frame format", { exact: true }),
      ).toBeEnabled();
      await page.getByLabel("Frame format", { exact: true }).selectOption(mime);
      const result = inspect(await downloaded(page, "Download frame"));
      expect(result.slice(0, 3)).toEqual([format, 64, 48]);
      expectSourceColor(result[3], frameIndex);
    }
  }
});
test("frame extraction rejects audio-only sources then recovers", async ({
  page,
}) => {
  await page.goto("/#frame");
  await page
    .getByLabel("Choose video", { exact: true })
    .setInputFiles("tests/fixtures/voice.wav");
  await expect(page.getByRole("status")).toContainText(/video track/i);
  await expect(
    page.getByRole("button", { name: "Download frame", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("Choose video", { exact: true }).setInputFiles(video);
  await expect(
    page.getByRole("button", { name: "Download frame", exact: true }),
  ).toBeEnabled();
});
test("composed frame extraction accounts for source trim and timeline offset", async ({
  page,
}) => {
  await page.goto("/#video");
  await page.getByLabel("Choose local media files").setInputFiles(video);
  await page.locator('.timeline-clip[data-kind="video"]').click();
  const start = page.getByLabel("Timeline start (s)");
  await start.fill("2");
  await start.blur();
  const sourceIn = page.getByLabel("Source in (s)");
  await sourceIn.fill("1");
  await sourceIn.blur();
  const playhead = page.getByLabel("Playhead (HH:MM:SS)");
  await playhead.fill("2.25");
  await playhead.blur();
  const result = inspect(await downloaded(page, "Save frame at 2.250s"));
  expect(result.slice(0, 3)).toEqual(["PNG", 64, 48]);
  expectSourceColor(result[3], 2);
});
for (const route of ["convert", "frame"])
  test(
    route + ": keyboard download, narrow reflow and dirty navigation",
    async ({ page }) => {
      await page.goto("/#" + route);
      await page
        .getByLabel(route === "convert" ? "Choose image" : "Choose video", {
          exact: true,
        })
        .setInputFiles(route === "convert" ? image : video);
      const button = page.getByRole("button", {
        name:
          route === "convert" ? "Download converted image" : "Download frame",
        exact: true,
      });
      await expect(button).toBeEnabled();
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
        }
      }
      await button.focus();
      const pending = page.waitForEvent("download");
      await page.keyboard.press("Enter");
      await pending;
      page.once("dialog", (dialog) => dialog.dismiss());
      await page
        .getByRole("button", { name: "Back to tools", exact: true })
        .click();
      await expect(page).toHaveURL(new RegExp("#" + route + "$"));
    },
  );
