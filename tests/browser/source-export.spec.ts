import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";

for (const mime of ["image/png", "image/jpeg", "image/webp"]) {
  test(`${mime}: import defaults to source format and dimensions, unchanged export preserves exact source bytes`, async ({
    page,
  }) => {
    const format = mime.split("/")[1];
    const buffer = execFileSync("python3", [
      "-c",
      `from PIL import Image; import sys; Image.new('RGB',(321,181),(12,90,160)).save(sys.stdout.buffer,format='${format.toUpperCase()}')`,
    ]);
    await page.goto("/#image");
    await page
      .locator("input[type=file]")
      .setInputFiles({ name: `source.${format}`, mimeType: mime, buffer });
    await page.getByRole("radio", { name: "Export", exact: true }).click();
    await expect(
      page.getByRole("combobox", { name: /^Export format/ }),
    ).toHaveValue(mime);
    await expect(
      page.getByLabel("Output width (px)", { exact: true }),
    ).toHaveValue("321");
    await expect(
      page.getByLabel("Output height (px)", { exact: true }),
    ).toHaveValue("181");
    const pending = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Export file", exact: true })
      .click();
    const result = await pending;
    expect((await readFile((await result.path())!)).equals(buffer)).toBe(true);
    await expect(page.locator(".editor-status")).toContainText(
      "no re-encoding",
    );
  });
}

test("MP4 import uses source format and measured video-track bitrate, unchanged export is byte-identical, and adding media preserves explicit settings", async ({
  page,
}) => {
  const source = path.resolve("tests/fixtures/video.mp4");
  const probe = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=bit_rate,width,height",
        "-of",
        "json",
        source,
      ],
      { encoding: "utf8" },
    ),
  ).streams[0];
  await page.goto("/#video");
  await page.locator("input[type=file]").setInputFiles(source);
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await expect(
    page.getByRole("combobox", { name: /^Export format/ }),
  ).toHaveValue("mp4");
  await expect(page.getByLabel("Video bitrate", { exact: true })).toHaveValue(
    probe.bit_rate,
  );
  await expect(
    page.getByLabel("Video bitrate", { exact: true }).locator("option:checked"),
  ).toHaveText("Same as video");
  await expect(page.locator(".inspector")).toContainText(
    "Identical source copy",
  );
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const result = await pending;
  expect(result.suggestedFilename()).toMatch(/\.mp4$/);
  expect(await readFile((await result.path())!)).toEqual(
    await readFile(source),
  );
  await expect(page.locator(".editor-status")).toContainText("no re-encoding");
  await page
    .getByRole("combobox", { name: /^Export format/ })
    .selectOption("webm");
  await page
    .getByLabel("Video bitrate", { exact: true })
    .selectOption("8000000");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
  await expect(
    page.getByRole("combobox", { name: /^Export format/ }),
  ).toHaveValue("webm");
  await expect(page.getByLabel("Video bitrate", { exact: true })).toHaveValue(
    "8000000",
  );
  await expect(page.locator(".inspector")).toContainText(
    "does not guarantee lossless",
  );
});

test("source video resolution is not silently downscaled even when re-encoding exceeds the current limit", async ({
  page,
}) => {
  const buffer = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "color=c=blue:s=2560x1440:r=24:d=0.2",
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
  await page.goto("/#video");
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "source-1440p.mp4", mimeType: "video/mp4", buffer });
  await expect(page.getByLabel("Width (px)", { exact: true })).toHaveValue(
    "2560",
  );
  await expect(page.getByLabel("Height (px)", { exact: true })).toHaveValue(
    "1440",
  );
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  expect(await readFile((await (await pending).path())!)).toEqual(buffer);
  await page.getByLabel("Rotation (°)", { exact: true }).fill("13.7");
  await page.getByLabel("Rotation (°)", { exact: true }).blur();
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  await expect(page.locator(".editor-status")).toContainText("1920 × 1080");
});
