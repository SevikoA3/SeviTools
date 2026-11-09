import { execFileSync } from "node:child_process";
import { test, expect, type Page } from "@playwright/test";

function quadrantPng() {
  return execFileSync("python3", [
    "-c",
    "from PIL import Image; import sys; im=Image.new('RGB',(8,8)); colors=[(64,96,128),(0,255,0),(0,0,255),(255,255,0)]; [im.paste(colors[y*2+x],(x*4,y*4,(x+1)*4,(y+1)*4)) for y in range(2) for x in range(2)]; im.save(sys.stdout.buffer,format='PNG')",
  ]);
}

async function samplePreview(page: Page) {
  return page
    .locator(".canvas-frame canvas")
    .evaluate((node: HTMLCanvasElement) => {
      const ctx = node.getContext("2d")!;
      return Array.from(
        ctx
          .getImageData(
            Math.floor(node.width * 0.25),
            Math.floor(node.height * 0.25),
            1,
            1,
          )
          .data.slice(0, 3),
      );
    });
}

async function samplePng(path: string) {
  return JSON.parse(
    execFileSync("python3", [
      "-c",
      "from PIL import Image; import json,sys; im=Image.open(sys.argv[1]).convert('RGB'); print(json.dumps(im.getpixel((im.width//4,im.height//4))))",
      path,
    ]).toString(),
  );
}

async function openQuadrants(page: Page) {
  await page.goto("/#image");
  await page.locator("input[type=file]").setInputFiles({
    name: "quadrants.png",
    mimeType: "image/png",
    buffer: quadrantPng(),
  });
}

test("image brightness adjusts dark and bright endpoints", async ({ page }) => {
  await openQuadrants(page);
  const brightness = page.getByLabel("Brightness", { exact: true });
  await brightness.focus();
  await brightness.press("Home");
  await expect.poll(() => samplePreview(page)).toEqual([0, 0, 0]);
  await brightness.press("End");
  await expect.poll(() => samplePreview(page)).toEqual([128, 192, 255]);
});

test("image contrast adjusts neutral and full-contrast endpoints", async ({
  page,
}) => {
  await openQuadrants(page);
  const contrast = page.getByLabel("Contrast", { exact: true });
  await contrast.focus();
  await contrast.press("Home");
  await expect.poll(() => samplePreview(page)).toEqual([127, 127, 127]);
  await contrast.press("End");
  await expect.poll(() => samplePreview(page)).toEqual([0, 64, 128]);
});

test("image saturation interpolates between grayscale and full color", async ({
  page,
}) => {
  await openQuadrants(page);
  const saturation = page.getByLabel("Saturation", { exact: true });
  await saturation.focus();
  await saturation.press("Home");
  const desaturated = await samplePreview(page);
  expect(
    Math.max(...desaturated) - Math.min(...desaturated),
  ).toBeLessThanOrEqual(1);
  expect(desaturated[0]).toBeGreaterThanOrEqual(90);
  expect(desaturated[0]).toBeLessThanOrEqual(93);
  await saturation.press("End");
  await expect.poll(() => samplePreview(page)).toEqual([37, 101, 165]);
});

test("image grayscale adjustment matches preview and export and persists through history", async ({
  page,
}) => {
  await openQuadrants(page);

  const grayscale = page.getByLabel("Grayscale", { exact: true });
  await expect(grayscale).toBeVisible();
  await grayscale.focus();
  await grayscale.press("End");
  await expect(grayscale).toHaveValue("100");
  const grayPreview = await samplePreview(page);
  expect(
    Math.max(...grayPreview) - Math.min(...grayPreview),
  ).toBeLessThanOrEqual(1);
  expect(grayPreview[0]).toBeGreaterThanOrEqual(90);
  expect(grayPreview[0]).toBeLessThanOrEqual(93);
  await expect(
    page.getByRole("button", { name: "Undo", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(grayscale).toHaveValue("0");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(grayscale).toHaveValue("100");
  await expect.poll(() => samplePreview(page)).toEqual(grayPreview);

  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await expect(page.locator(".editor-status")).toContainText(
    "Project and source copies are saved",
  );
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const exported = await samplePng(await (await download).path()!);
  expect(Math.max(...exported) - Math.min(...exported)).toBeLessThanOrEqual(1);
  expect(exported).toEqual(grayPreview);
  await expect(page.locator(".inspector")).not.toContainText(
    "Identical source copy",
  );

  await page.reload();
  await page
    .getByRole("button", { name: "Restore project", exact: true })
    .click();
  await expect(page.getByLabel("Grayscale", { exact: true })).toHaveValue(
    "100",
  );
  await expect.poll(() => samplePreview(page)).toEqual(grayPreview);
});
