import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

async function drop(
  page: Page,
  selector: string,
  names: string[],
  options: { width?: number; height?: number; expectActive?: boolean } = {},
) {
  const { width = 32, height = 20, expectActive = false } = options;
  const data = await page.evaluateHandle(
    ({ names, width, height }) => {
      const transfer = new DataTransfer();
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const bytes = Uint8Array.from(
        atob(canvas.toDataURL("image/png").split(",")[1]),
        (c) => c.charCodeAt(0),
      );
      for (const name of names)
        transfer.items.add(new File([bytes], name, { type: "image/png" }));
      return transfer;
    },
    { names, width, height },
  );
  await page
    .locator(selector)
    .dispatchEvent("dragenter", { dataTransfer: data });
  if (expectActive)
    await expect(page.locator(selector)).toHaveClass(/drag-active/);
  await page
    .locator(selector)
    .dispatchEvent("dragover", { dataTransfer: data });
  await page.locator(selector).dispatchEvent("drop", { dataTransfer: data });
  await data.dispose();
}

async function dropFixture(
  page: Page,
  selector: string,
  fixture: string,
  name: string,
  type: string,
) {
  const data = await page.evaluateHandle(
    ({ contents, name, type }) => {
      const transfer = new DataTransfer();
      const bytes = Uint8Array.from(atob(contents), (value) =>
        value.charCodeAt(0),
      );
      transfer.items.add(new File([bytes], name, { type }));
      return transfer;
    },
    {
      contents: readFileSync(path.resolve("tests/fixtures", fixture)).toString(
        "base64",
      ),
      name,
      type,
    },
  );
  await page
    .locator(selector)
    .dispatchEvent("dragenter", { dataTransfer: data });
  await expect(page.locator(selector)).toHaveClass(/drag-active/);
  await page
    .locator(selector)
    .dispatchEvent("dragover", { dataTransfer: data });
  await page.locator(selector).dispatchEvent("drop", { dataTransfer: data });
  await data.dispose();
}

test("compressor accepts a file drop and rejects multiple replacements without losing the source", async ({
  page,
}) => {
  await page.goto("/#compress");
  await drop(page, ".compression-source", ["dropped.png"]);
  await expect(
    page.getByLabel("Compression width (px)", { exact: true }),
  ).toHaveValue("32");
  await page
    .getByRole("button", { name: "Estimate size", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Download compressed image",
      exact: true,
    }),
  ).toBeEnabled();
  await drop(page, ".compression-source", ["one.png", "two.png"]);
  await expect(page.locator(".editor-status")).toContainText("one image");
  await expect(
    page.getByRole("button", {
      name: "Download compressed image",
      exact: true,
    }),
  ).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "Replace image", exact: true }),
  ).toBeEnabled();
});

test("batch accepts multiple dropped files and retains files from earlier drops", async ({
  page,
}) => {
  await page.goto("/#batch-convert");
  await drop(page, ".batch-drop-area", ["one.png", "two.png"]);
  await drop(page, ".batch-drop-area", ["three.png"]);
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(3);
  await page
    .getByRole("button", { name: "Convert pending files", exact: true })
    .click();
  await expect(page.locator(".editor-status")).toContainText("3 ready");
  await expect(page.locator(".batch-drop-area")).not.toHaveClass(/drag-active/);
});

test("existing editor still imports dropped media", async ({ page }) => {
  await page.goto("/#image");
  await drop(page, ".preview-stage", ["editor-drop.png"]);
  await expect(page.getByLabel("Rotation (°)", { exact: true })).toBeVisible();
});

test("crop image replaces its source from the crop workspace", async ({
  page,
}) => {
  await page.goto("/#crop-image");
  await drop(page, ".file-drop-area", ["initial.png"]);
  await expect(page.locator(".file-drop-area")).toHaveCount(0);
  await expect(page.getByLabel("Crop width (px)")).toHaveValue("32");

  await drop(page, ".file-tool-workspace", ["replacement.png"], {
    width: 21,
    height: 13,
    expectActive: true,
  });
  await expect(page.getByLabel("Crop width (px)")).toHaveValue("21");
});

test("image converter hides the source prompt and accepts replacement drops", async ({
  page,
}) => {
  await page.goto("/#convert");
  await drop(page, ".file-drop-area", ["initial.png"]);
  await expect(page.locator(".file-drop-area")).toHaveCount(0);
  await expect(page.getByText("32 × 20 px", { exact: true })).toBeVisible();
  const preview = page.locator(".file-tool-preview");
  const previousImage = await preview.getAttribute("src");

  await drop(page, ".file-tool-workspace", ["replacement.png"], {
    width: 21,
    height: 13,
    expectActive: true,
  });
  await expect(page.getByText("21 × 13 px", { exact: true })).toBeVisible();
  await expect.poll(() => preview.getAttribute("src")).not.toBe(previousImage);
});

test("video workspace hides the source prompt and replaces the current file", async ({
  page,
}) => {
  await page.goto("/#video-crop");
  await page
    .locator('input[type="file"]')
    .setInputFiles(path.resolve("tests/fixtures/video.mp4"));
  const videoPreview = page.getByLabel("Source video preview");
  await expect(videoPreview).toBeVisible();
  await expect(page.locator(".file-drop-area")).toHaveCount(0);
  const previousVideo = await videoPreview.getAttribute("src");
  await dropFixture(
    page,
    ".file-tool-workspace",
    "video.mp4",
    "replacement.mp4",
    "video/mp4",
  );
  await expect
    .poll(() => videoPreview.getAttribute("src"))
    .not.toBe(previousVideo);
});

test("audio workspace hides the source prompt and replaces the current file", async ({
  page,
}) => {
  await page.goto("/#trim-audio");
  await page
    .getByLabel("Choose local audio")
    .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
  const audioPreview = page.getByLabel("Source audio preview");
  await expect(audioPreview).toBeVisible();
  await expect(page.locator(".file-drop-area")).toHaveCount(0);
  const previousAudio = await audioPreview.getAttribute("src");
  await dropFixture(
    page,
    ".file-tool-workspace",
    "voice.wav",
    "replacement.wav",
    "audio/wav",
  );
  await expect
    .poll(() => audioPreview.getAttribute("src"))
    .not.toBe(previousAudio);
});

test("video converter accepts replacement drops after probing the source", async ({
  page,
}) => {
  await page.goto("/#trim-video");
  await page
    .locator('input[type="file"]')
    .setInputFiles(path.resolve("tests/fixtures/video.mp4"));
  const videoPreview = page.getByLabel("Video preview");
  await expect(videoPreview).toBeVisible();
  await expect(page.locator(".file-drop-area")).toHaveCount(0);
  const previousVideo = await videoPreview.getAttribute("src");
  await dropFixture(
    page,
    ".file-tool-workspace",
    "video.mp4",
    "replacement.mp4",
    "video/mp4",
  );
  await expect
    .poll(() => videoPreview.getAttribute("src"))
    .not.toBe(previousVideo);
});

for (const route of ["compress", "batch-convert"]) {
  test(`${route}: a drop during encoding cannot replace or append files`, async ({
    page,
  }) => {
    await page.goto(`/#${route}`);
    await page.locator('input[type="file"]').setInputFiles({
      name: "working.png",
      mimeType: "image/png",
      buffer: execFileSync(
        "python3",
        [
          "-c",
          "from PIL import Image; import random,sys; im=Image.frombytes('RGB',(2000,2000),random.Random(42).randbytes(12000000)); im.save(sys.stdout.buffer,format='PNG')",
        ],
        { maxBuffer: 16 * 1024 * 1024 },
      ),
    });
    if (route === "compress") {
      await expect(
        page.getByLabel("Compression format", { exact: true }),
      ).toBeEnabled();
      await page
        .getByLabel("Compression format", { exact: true })
        .selectOption("image/webp");
      await page
        .getByRole("button", { name: "Estimate size", exact: true })
        .click();
      await drop(page, ".compression-source", ["must-not-replace.png"]);
      await expect(
        page.getByLabel("Compression width (px)", { exact: true }),
      ).toHaveValue("2000");
      await expect(
        page.getByRole("button", {
          name: "Download compressed image",
          exact: true,
        }),
      ).toBeEnabled();
    } else {
      await page
        .getByLabel("Batch output format", { exact: true })
        .selectOption("image/webp");
      await page
        .getByRole("button", { name: "Convert pending files", exact: true })
        .click();
      await drop(page, ".batch-drop-area", ["must-not-append.png"]);
      await expect(page.locator(".editor-status")).toContainText("1 ready");
      await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
    }
  });
}
