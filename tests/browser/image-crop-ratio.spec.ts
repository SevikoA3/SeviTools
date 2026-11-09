import { execFileSync } from "node:child_process";
import { test, expect } from "@playwright/test";

function source() {
  return execFileSync("python3", [
    "-c",
    "from PIL import Image; import sys; im=Image.new('RGB',(320,200)); px=im.load(); [px.__setitem__((x,y),(220,40,40) if y<10 else (40,200,60) if y<190 else (30,60,220)) for y in range(200) for x in range(320)]; im.save(sys.stdout.buffer,format='PNG')",
  ]);
}

async function openImage(page: import("@playwright/test").Page) {
  page.setDefaultTimeout(5000);
  await page.goto("/#image");
  await page.locator('input[type="file"]').setInputFiles({
    name: "320x200.png",
    mimeType: "image/png",
    buffer: source(),
  });
  await expect(page.locator(".editor-status")).toContainText("is ready.");
}

async function exportedDimensions(page: import("@playwright/test").Page) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const path = await (await download).path();
  return JSON.parse(
    execFileSync("python3", [
      "-c",
      "from PIL import Image; import json,sys; im=Image.open(sys.argv[1]); print(json.dumps(im.size))",
      path!,
    ]).toString(),
  );
}

async function exportedTopPixel(page: import("@playwright/test").Page) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const path = await (await download).path();
  return JSON.parse(
    execFileSync("python3", [
      "-c",
      "from PIL import Image; import json,sys; im=Image.open(sys.argv[1]).convert('RGB'); print(json.dumps(im.getpixel((0,0))))",
      path!,
    ]).toString(),
  );
}

test("16:9 crop changes the exported image canvas to the cropped region", async ({
  page,
}) => {
  await openImage(page);
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await page.getByRole("radio", { name: "Edit", exact: true }).click();
  await page.getByText("Source crop area", { exact: true }).click();
  await page
    .getByLabel("Crop aspect ratio", { exact: true })
    .selectOption("16:9", { timeout: 1500 });
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await expect(
    page.getByLabel("Output width (px)", { exact: true }),
  ).toHaveValue("320");
  await expect(
    page.getByLabel("Output height (px)", { exact: true }),
  ).toHaveValue("180");
  expect(await exportedDimensions(page)).toEqual([320, 180]);
  expect(await exportedTopPixel(page)).toEqual([40, 200, 60]);
});

test("crop ratio can be undone and redone without losing output dimensions", async ({
  page,
}) => {
  await openImage(page);
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await page.getByRole("radio", { name: "Edit", exact: true }).click();
  await page.getByText("Source crop area", { exact: true }).click();
  const ratio = page.getByLabel("Crop aspect ratio", { exact: true });
  await ratio.selectOption("16:9");
  await expect(page.getByLabel("Undo", { exact: true })).toBeEnabled();
  await page.getByLabel("Undo", { exact: true }).click();
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await expect(
    page.getByLabel("Output height (px)", { exact: true }),
  ).toHaveValue("200");
  await page.getByRole("radio", { name: "Edit", exact: true }).click();
  await page.getByLabel("Redo", { exact: true }).click();
  await expect(
    page.getByLabel("Crop aspect ratio", { exact: true }),
  ).toHaveValue("16/9");
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await expect(
    page.getByLabel("Output height (px)", { exact: true }),
  ).toHaveValue("180");
});

test("a cropped image is not treated as an identical source copy", async ({
  page,
}) => {
  await openImage(page);
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await page.getByRole("radio", { name: "Edit", exact: true }).click();
  await page.getByText("Source crop area", { exact: true }).click();
  await page
    .getByLabel("Crop aspect ratio", { exact: true })
    .selectOption("16:9");
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await expect(
    page.getByText("Unedited: identical source copy.", { exact: false }),
  ).toHaveCount(0);
  await expect(
    page.getByText(/Edited: PNG is lossless/, { exact: false }),
  ).toBeVisible();
});

test("custom 3:2 crop changes output ratio and pixels", async ({ page }) => {
  await openImage(page);
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await page.getByRole("radio", { name: "Edit", exact: true }).click();
  await page.getByText("Source crop area", { exact: true }).click();
  await page
    .getByLabel("Crop aspect ratio", { exact: true })
    .selectOption("custom", { timeout: 1500 });
  await expect(
    page.getByLabel("Custom crop ratio width", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Custom crop ratio width", { exact: true }).fill("3");
  await page.getByLabel("Custom crop ratio height", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Apply custom crop ratio" }).click();
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await expect(
    page.getByLabel("Output width (px)", { exact: true }),
  ).toHaveValue("300");
  await expect(
    page.getByLabel("Output height (px)", { exact: true }),
  ).toHaveValue("200");
  expect(await exportedDimensions(page)).toEqual([300, 200]);
  expect(await exportedTopPixel(page)).toEqual([220, 40, 40]);
});

test("numeric crop bounds determine exported dimensions and can be undone", async ({
  page,
}) => {
  await openImage(page);
  await page.getByText("Source crop area", { exact: true }).click();
  await page.getByLabel("Crop height (%)", { exact: true }).fill("50");
  await page.getByLabel("Crop height (%)", { exact: true }).press("Enter");
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  expect(await exportedDimensions(page)).toEqual([320, 100]);
  expect(await exportedTopPixel(page)).toEqual([220, 40, 40]);
  await page.getByLabel("Undo", { exact: true }).click();
  expect(await exportedDimensions(page)).toEqual([320, 200]);
  await page.getByLabel("Redo", { exact: true }).click();
  expect(await exportedDimensions(page)).toEqual([320, 100]);
});

test("choosing Free does not mask a named preset restored by Undo", async ({
  page,
}) => {
  await openImage(page);
  await page.getByText("Source crop area", { exact: true }).click();
  const ratio = page.getByLabel("Crop aspect ratio", { exact: true });
  await ratio.selectOption("16/9");
  await ratio.selectOption("1/1");
  await ratio.selectOption("free");
  await page.getByLabel("Undo", { exact: true }).click();
  await expect(ratio).toHaveValue("16/9");
  await expect(page.getByLabel("Crop height (%)", { exact: true })).toHaveValue(
    "90",
  );
});

test("custom ratios recover alongside geometry through Undo, Redo and local restore", async ({
  page,
}) => {
  await openImage(page);
  await page.getByText("Source crop area", { exact: true }).click();
  const ratio = page.getByLabel("Crop aspect ratio", { exact: true });
  const width = page.getByLabel("Custom crop ratio width", { exact: true });
  const height = page.getByLabel("Custom crop ratio height", { exact: true });
  await ratio.selectOption("custom");
  await width.fill("7");
  await height.fill("5");
  await page
    .getByRole("button", { name: "Apply custom crop ratio", exact: true })
    .click();
  await width.fill("6");
  await height.fill("5");
  await page
    .getByRole("button", { name: "Apply custom crop ratio", exact: true })
    .click();
  await page.getByLabel("Undo", { exact: true }).click();
  await expect(ratio).toHaveValue("custom");
  await expect
    .poll(
      async () =>
        Number(await width.inputValue()) / Number(await height.inputValue()),
    )
    .toBeCloseTo(1.4, 3);
  await page.getByLabel("Redo", { exact: true }).click();
  await expect(ratio).toHaveValue("custom");
  await expect
    .poll(
      async () =>
        Number(await width.inputValue()) / Number(await height.inputValue()),
    )
    .toBeCloseTo(1.2, 3);
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await expect(page.locator(".editor-status")).toContainText(
    "Project and source copies are saved",
  );
  await page.reload();
  await page
    .getByRole("button", { name: "Restore project", exact: true })
    .click();
  await page.getByText("Source crop area", { exact: true }).click();
  await expect(ratio).toHaveValue("custom");
  await expect
    .poll(
      async () =>
        Number(await width.inputValue()) / Number(await height.inputValue()),
    )
    .toBeCloseTo(1.2, 3);
  expect(await exportedDimensions(page)).toEqual([240, 200]);
});
