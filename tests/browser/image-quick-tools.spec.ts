import { expect, test, type Download, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";

const image = {
  name: "stripes.png",
  mimeType: "image/png",
  buffer: execFileSync("python3", [
    "-c",
    "from PIL import Image; import sys; im=Image.new('RGB',(80,40),'red'); im.paste('blue',(40,0,80,40)); im.save(sys.stdout.buffer,'PNG')",
  ]),
};

async function field(page: Page, label: string, value: string) {
  const input = page.getByLabel(label, { exact: true });
  await input.fill(value);
  await input.blur();
}

async function pixels(download: Download) {
  return JSON.parse(
    execFileSync(
      "python3",
      [
        "-c",
        "from PIL import Image; import json,sys; im=Image.open(sys.argv[1]).convert('RGBA'); print(json.dumps([list(im.size), list(im.getpixel((0,0))), list(im.getpixel((im.width-1,im.height-1)))]))",
        (await download.path())!,
      ],
      { encoding: "utf8" },
    ),
  );
}

test("image and video navigation shows focused tools and keeps project bookmarks", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: /Image editor|Video editor/ }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Image", exact: true }).click();
  await expect(
    page.getByRole("main").getByRole("link", { name: /Crop image/ }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /Video converter/ })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Video", exact: true }).click();
  await expect(
    page.getByRole("main").getByRole("link", { name: /Video converter/ }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /Crop image/ })).toHaveCount(0);
  await page.goto("/#video");
  await expect(
    page.getByRole("button", { name: "Restore project" }),
  ).toBeVisible();
});

test("Crop image applies a ratio and exact source-pixel offsets", async ({
  page,
}) => {
  await page.goto("/#crop-image");
  await page.getByLabel("Choose local file").setInputFiles(image);
  await page.getByLabel("Crop aspect ratio").selectOption("1:1");
  await expect(page.getByLabel("Crop width (px)")).toHaveValue("40");
  await field(page, "Crop X (px)", "40");
  await field(page, "Crop width (px)", "20");
  await expect(page.getByLabel("Crop height (px)")).toHaveValue("20");
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download cropped image" }).click();
  expect(await pixels(await pending)).toEqual([
    [20, 20],
    [0, 0, 255, 255],
    [0, 0, 255, 255],
  ]);
});

test("Image Resize can reframe a crop before producing the requested dimensions", async ({
  page,
}) => {
  await page.goto("/#resize-image");
  await page.getByLabel("Choose local file").setInputFiles(image);
  await page.getByRole("switch", { name: "Lock aspect ratio" }).click();
  await field(page, "Width (px)", "20");
  await field(page, "Height (px)", "20");
  await page.getByLabel("Fit image").selectOption("crop");
  await field(page, "Crop X (px)", "40");
  await page.getByRole("button", { name: "Resize image", exact: true }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download resized image" }).click();
  expect(await pixels(await pending)).toEqual([
    [20, 20],
    [0, 0, 255, 255],
    [0, 0, 255, 255],
  ]);
  await page.getByLabel("Fit image").selectOption("contain");
  await expect(
    page.getByRole("button", { name: "Download resized image" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Resize image", exact: true }).click();
  const padded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download resized image" }).click();
  expect(await pixels(await padded)).toEqual([
    [20, 20],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]);
});

test("Crop selection moves with keyboard and resizes with a pointer on a narrow screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#crop-image");
  await page.getByLabel("Choose local file").setInputFiles(image);
  await page.getByLabel("Crop aspect ratio").selectOption("1:1");
  const move = page.getByRole("button", { name: "Move crop", exact: true });
  await move.press("ArrowRight");
  await expect(page.getByLabel("Crop X (px)")).toHaveValue("21");
  const handle = page.getByRole("button", {
    name: "Resize crop from bottom right",
  });
  await handle.scrollIntoViewIfNeeded();
  const hit = (await handle.boundingBox())!;
  expect(hit.width).toBeGreaterThanOrEqual(44);
  expect(hit.height).toBeGreaterThanOrEqual(44);
  const x = hit.x + hit.width / 2;
  const y = hit.y + hit.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 35, y - 35, { steps: 4 });
  await page.mouse.up();
  const cropWidth = Number(
    await page.getByLabel("Crop width (px)").inputValue(),
  );
  expect(cropWidth).toBeLessThan(40);
  await expect(page.getByLabel("Crop height (px)")).toHaveValue(
    String(cropWidth),
  );
  const horizontal = await page.getByLabel("Crop X (px)").boundingBox();
  const vertical = await page.getByLabel("Crop Y (px)").boundingBox();
  expect(Math.abs(horizontal!.y - vertical!.y)).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Dark mode" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.getByLabel("Crop aspect ratio")).toHaveCSS(
    "background-color",
    "rgb(22, 26, 32)",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(1);
  await page.screenshot({
    path: "validation/image-crop-mobile-dark.png",
    fullPage: true,
  });
});
