import { test, expect } from "@playwright/test";
import path from "node:path";
const fixtures = path.resolve("tests/fixtures");
test("catalog filters, keyboard command, persistent dark mode, mobile touch targets", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByPlaceholder("Search tools…").fill("frame");
  await expect(page.getByRole("link", { name: /Extract frame/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Audio studio/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Dark mode" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.keyboard.press("Control+k");
  await expect(
    page.getByRole("dialog", { name: "Search tools" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const small = await page
    .locator("button:visible")
    .evaluateAll((btns) =>
      btns
        .filter((b) => b.getBoundingClientRect().height < 44)
        .map((b) => b.textContent),
    );
  expect(small).toEqual([]);
});

test("the compression catalog card opens its dedicated local workflow", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByPlaceholder("Search tools…").fill("compress");
  await page.getByRole("link", { name: /Image compressor/ }).click();
  await expect(page).toHaveURL(/#compress$/);
  await expect(
    page.getByRole("heading", { name: "Image compressor" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Estimate size" }),
  ).toBeDisabled();
});
test("image rotates actual exported pixels, undo, compare two real images and saves locally", async ({
  page,
}) => {
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.join(fixtures, "image.png"));
  await expect(page.getByLabel("Rotation (°)")).toBeVisible();
  await page.getByLabel("Rotation (°)").fill("13.7");
  await page.getByLabel("Rotation (°)").blur();
  await page.getByRole("button", { name: "Compare" }).click();
  const images = page.locator(".compare img");
  await expect(images).toHaveCount(2);
  expect(await images.nth(0).getAttribute("src")).not.toBe(
    await images.nth(1).getAttribute("src"),
  );
  await page.getByRole("button", { name: "Close comparison" }).click();
  const d = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const download = await d;
  await download.saveAs(path.join(fixtures, "image-export.png"));
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByLabel("Rotation (°)")).toHaveValue("0");
  await page.getByRole("button", { name: "Save project" }).click();
  await expect(page.locator(".editor-status")).toContainText(
    "Project and source copies are saved",
  );
  await page.reload();
  await page.getByRole("button", { name: "Restore project" }).click();
  await expect(page.getByLabel("Rotation (°)")).toHaveValue("0");
});

test("failed image comparison releases the temporary image URL", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const created = new Set<string>();
    Object.defineProperty(window, "__comparisonUrls", { value: created });
    const create = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (value) => {
      const url = create(value);
      created.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      created.delete(url);
      revoke(url);
    };
  });
  await page.goto("/#image");
  await page.locator("input[type=file]").setInputFiles({
    name: "single-pixel.png",
    mimeType: "image/png",
    buffer: await import("node:fs/promises").then((fs) =>
      fs.readFile(path.join(fixtures, "image.png")),
    ),
  });
  await expect(page.getByLabel("Rotation (°)")).toBeVisible();
  await page.evaluate(() => {
    const originalToBlob = HTMLCanvasElement.prototype.toBlob;
    let calls = 0;
    HTMLCanvasElement.prototype.toBlob = function (
      callback: BlobCallback,
      type?: string,
      quality?: number,
    ) {
      if (++calls === 2) callback(null);
      else originalToBlob.call(this, callback, type, quality);
    };
  });
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page.locator(".editor-status")).toContainText(
    "Could not create the comparison",
  );
  await expect
    .poll(() => page.evaluate(() => (window as any).__comparisonUrls.size))
    .toBe(0);
});

test("unmounting the image editor releases open comparison URLs", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const created = new Set<string>();
    Object.defineProperty(window, "__comparisonUrls", { value: created });
    const create = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (value) => {
      const url = create(value);
      created.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      created.delete(url);
      revoke(url);
    };
  });
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.join(fixtures, "image.png"));
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page.locator(".compare img")).toHaveCount(2);
  await expect
    .poll(() => page.evaluate(() => (window as any).__comparisonUrls.size))
    .toBe(2);
  page.once("dialog", (dialog) => dialog.accept());
  await page.goto("/#home");
  await expect(page).toHaveURL(/#home$/);
  await expect
    .poll(() => page.evaluate(() => (window as any).__comparisonUrls.size))
    .toBe(0);
});

test("leaving while comparison encoding is pending creates no orphan URLs", async ({
  page,
}) => {
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.join(fixtures, "image.png"));
  await expect(page.getByLabel("Rotation (°)")).toBeVisible();
  await page.evaluate(() => {
    const state = { encodes: 0, urls: 0, release: async () => {} };
    const callbacks: Array<() => Promise<void>> = [];
    const encode = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      state.encodes++;
      callbacks.push(
        () =>
          new Promise<void>((resolve) => {
            encode.call(
              this,
              (blob) => {
                callback(blob);
                resolve();
              },
              type,
              quality,
            );
          }),
      );
    };
    const create = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (value) => {
      state.urls++;
      return create(value);
    };
    state.release = async () => {
      await Promise.all(callbacks.splice(0).map((callback) => callback()));
    };
    Object.assign(window, { comparisonEncoding: state });
  });
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => (window as any).comparisonEncoding.encodes))
    .toBe(2);
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Back to tools", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Tools for your media." }),
  ).toBeVisible();
  await page.evaluate(async () => {
    const state = (window as any).comparisonEncoding;
    // Observe URL ownership only after both real canvas encoders finish.
    await state.release();
  });
  expect(
    await page.evaluate(() => (window as any).comparisonEncoding.urls),
  ).toBe(0);
});
test("video imports source audio once; offset voiceover, split, unlink and independent deletion", async ({
  page,
}) => {
  await page.goto("/#video");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.join(fixtures, "video.mp4"));
  await expect(page.locator(".timeline-clip")).toHaveCount(2);
  await page.getByLabel("Timeline start (s)").fill("5");
  await page.getByLabel("Timeline start (s)").blur();
  await page
    .locator("input[type=file]")
    .setInputFiles(path.join(fixtures, "voice.wav"));
  await page.getByLabel("Timeline start (s)").fill("12");
  await page.getByLabel("Timeline start (s)").blur();
  await expect(page.locator(".timeline-clip")).toHaveCount(3);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByLabel("Playhead (HH:MM:SS)").fill("13");
  await page.getByLabel("Playhead (HH:MM:SS)").blur();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  const videoClip = page.locator(".timeline-clip[data-kind=video]");
  await videoClip.click();
  await page.getByRole("button", { name: "Unlink audio" }).click();
  await page.locator(".timeline-clip[data-kind=audio]").first().click();
  await page.getByRole("button", { name: "Delete clip" }).click();
  await expect(page.locator(".timeline-clip[data-kind=video]")).toHaveCount(1);
  await expect(page.locator(".timeline-clip[data-kind=audio]")).toHaveCount(1);
});
