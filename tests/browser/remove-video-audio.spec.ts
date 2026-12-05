import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

const input = "tests/fixtures/video.mp4";

function pictureHashes(path: string) {
  return execFileSync(
    "ffmpeg",
    ["-v", "error", "-i", path, "-map", "0:v", "-f", "framemd5", "pipe:1"],
    { encoding: "utf8" },
  )
    .split("\n")
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => line.split(",").at(-1)?.trim());
}

test("remove video audio keeps every source frame and produces no audio track", async ({
  page,
}) => {
  await page.goto("/#remove-video-audio");
  await page.getByLabel("Choose local video").setInputFiles(input);
  await page.getByRole("button", { name: "Remove audio", exact: true }).click();
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download video without audio" })
    .click();
  const result = (await (await download).path())!;
  const tracks = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "stream=codec_type",
      "-of",
      "csv=p=0",
      result,
    ],
    { encoding: "utf8" },
  );
  expect(tracks.trim()).toBe("video");
  expect(pictureHashes(result)).toEqual(pictureHashes(input));
});

test("remove video audio keeps WebM as WebM after rejecting an unreadable upload", async ({
  page,
}) => {
  const webm = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-i",
    input,
    "-t",
    "1",
    "-c:v",
    "libvpx-vp9",
    "-c:a",
    "libopus",
    "-f",
    "webm",
    "pipe:1",
  ]);
  await page.goto("/#remove-video-audio");
  const picker = page.getByLabel("Choose local video");
  const remove = page.getByRole("button", {
    name: "Remove audio",
    exact: true,
  });
  await picker.setInputFiles({
    name: "broken.webm",
    mimeType: "video/webm",
    buffer: Buffer.from("broken"),
  });
  await remove.click();
  await expect(page.locator(".editor-status.error")).toBeVisible();
  await picker.setInputFiles({
    name: "source.webm",
    mimeType: "video/webm",
    buffer: webm,
  });
  await remove.click();
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download video without audio" })
    .click();
  const result = await download;
  expect(result.suggestedFilename()).toBe("source-no-audio.webm");
  const path = (await result.path())!;
  const streams = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "stream=codec_name,codec_type",
        "-of",
        "json",
        path,
      ],
      { encoding: "utf8" },
    ),
  );
  expect(streams.streams).toEqual([{ codec_name: "vp9", codec_type: "video" }]);
  expect(pictureHashes(path)).toHaveLength(30);
});
