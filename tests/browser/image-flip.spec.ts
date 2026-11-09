import { execFileSync } from "node:child_process";
import { test, expect, type Page } from "@playwright/test";

function quadrantPng() {
  return execFileSync("python3", [
    "-c",
    "from PIL import Image; import sys; im=Image.new('RGB',(8,8)); colors=[(255,0,0),(0,255,0),(0,0,255),(255,255,0)]; [im.paste(colors[y*2+x],(x*4,y*4,(x+1)*4,(y+1)*4)) for y in range(2) for x in range(2)]; im.save(sys.stdout.buffer,format='PNG')",
  ]);
}

async function previewCorners(page: Page) {
  return page
    .locator(".canvas-frame canvas")
    .evaluate((node: HTMLCanvasElement) => {
      const ctx = node.getContext("2d")!;
      return [
        [0.25, 0.25],
        [0.75, 0.25],
        [0.25, 0.75],
        [0.75, 0.75],
      ].map(([x, y]) =>
        Array.from(
          ctx
            .getImageData(
              Math.floor(node.width * x),
              Math.floor(node.height * y),
              1,
              1,
            )
            .data.slice(0, 3),
        ),
      );
    });
}

async function exportedCorners(downloadPath: string) {
  return JSON.parse(
    execFileSync("python3", [
      "-c",
      "from PIL import Image; import json,sys; im=Image.open(sys.argv[1]).convert('RGB'); w,h=im.size; print(json.dumps([im.getpixel((int(w*x),int(h*y))) for x,y in [(0.25,0.25),(0.75,0.25),(0.25,0.75),(0.75,0.75)]]))",
      downloadPath,
    ]).toString(),
  );
}

test("image flip toggles preserve preview/export pixels and undo history", async ({
  page,
}) => {
  await page.goto("/#image");
  await page.locator("input[type=file]").setInputFiles({
    name: "quadrants.png",
    mimeType: "image/png",
    buffer: quadrantPng(),
  });

  const horizontal = page.getByRole("button", {
    name: "Flip horizontal",
    exact: true,
  });
  const vertical = page.getByRole("button", {
    name: "Flip vertical",
    exact: true,
  });
  await expect(horizontal).toHaveAttribute("aria-pressed", "false");
  await expect(vertical).toHaveAttribute("aria-pressed", "false");

  await horizontal.click();
  await expect(horizontal).toHaveAttribute("aria-pressed", "true");
  const horizontalPixels = [
    [0, 255, 0],
    [255, 0, 0],
    [255, 255, 0],
    [0, 0, 255],
  ];
  await expect.poll(() => previewCorners(page)).toEqual(horizontalPixels);
  const horizontalDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  expect(
    await exportedCorners(await (await horizontalDownload).path()),
  ).toEqual(horizontalPixels);

  await vertical.click();
  await expect(vertical).toHaveAttribute("aria-pressed", "true");
  await horizontal.click();
  await expect(horizontal).toHaveAttribute("aria-pressed", "false");
  const verticalPixels = [
    [0, 0, 255],
    [255, 255, 0],
    [255, 0, 0],
    [0, 255, 0],
  ];
  await expect.poll(() => previewCorners(page)).toEqual(verticalPixels);
  const verticalDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  expect(await exportedCorners(await (await verticalDownload).path())).toEqual(
    verticalPixels,
  );

  await horizontal.click();
  await expect(horizontal).toHaveAttribute("aria-pressed", "true");
  const bothPixels = [
    [255, 255, 0],
    [0, 0, 255],
    [0, 255, 0],
    [255, 0, 0],
  ];
  await expect.poll(() => previewCorners(page)).toEqual(bothPixels);
  const bothDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  expect(await exportedCorners(await (await bothDownload).path())).toEqual(
    bothPixels,
  );

  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(horizontal).toHaveAttribute("aria-pressed", "false");
  await expect(vertical).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => previewCorners(page)).toEqual(verticalPixels);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(vertical).toHaveAttribute("aria-pressed", "true");
  await expect(horizontal).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => previewCorners(page)).toEqual(bothPixels);
});

test("image flip persists in the local project and prevents source-copy export", async ({
  page,
}) => {
  await page.goto("/#image");
  await page.locator("input[type=file]").setInputFiles({
    name: "quadrants.png",
    mimeType: "image/png",
    buffer: quadrantPng(),
  });
  await page
    .getByRole("button", { name: "Flip horizontal", exact: true })
    .click();
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await expect(page.locator(".editor-status")).toContainText(
    "Project and source copies are saved",
  );
  await page.reload();
  await page
    .getByRole("button", { name: "Restore project", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Flip horizontal", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(() => previewCorners(page))
    .toEqual([
      [0, 255, 0],
      [255, 0, 0],
      [255, 255, 0],
      [0, 0, 255],
    ]);

  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  expect((await downloaded).suggestedFilename()).toBe("sevitools-image.png");
  expect(await exportedCorners(await (await downloaded).path())).toEqual([
    [0, 255, 0],
    [255, 0, 0],
    [255, 255, 0],
    [0, 0, 255],
  ]);
});
