import { execFileSync } from "node:child_process";
import { test, expect } from "@playwright/test";

function source() {
  return execFileSync("python3", [
    "-c",
    "from PIL import Image; import sys; Image.new('RGB',(320,200),(90,120,150)).save(sys.stdout.buffer,format='PNG')",
  ]);
}

function quadrantSource() {
  return execFileSync("python3", [
    "-c",
    "from PIL import Image; import sys; im=Image.new('RGB',(160,160)); p=im.load(); [p.__setitem__((x,y),(255,0,0) if x<80 and y<80 else (0,255,0) if x>=80 and y<80 else (0,0,255) if x<80 else (255,255,0)) for y in range(160) for x in range(160)]; im.save(sys.stdout.buffer,format='PNG')",
  ]);
}

async function openQuadrantImage(
  page: import("@playwright/test").Page,
  route: string,
) {
  page.setDefaultTimeout(5000);
  await page.goto(route);
  await page.locator('input[type="file"]').setInputFiles({
    name: "quadrants.png",
    mimeType: "image/png",
    buffer: quadrantSource(),
  });
  if (route === "/#resize-image")
    await page.getByLabel("Resize by", { exact: true }).selectOption("preset");
  await expect(page.locator(".crop-preview")).toBeVisible();
}

async function downloadedPixel(
  page: import("@playwright/test").Page,
  buttonName: string,
  x: number,
  y: number,
) {
  const downloadReady = page.waitForEvent("download");
  await page.getByRole("button", { name: buttonName, exact: true }).click();
  const file = await downloadReady;
  const path = await file.path();
  if (!path) throw new Error("The image download has no temporary path.");
  return JSON.parse(
    execFileSync("python3", [
      "-c",
      "from PIL import Image; import json,sys; print(json.dumps(list(Image.open(sys.argv[1]).convert('RGB').getpixel((int(sys.argv[2]),int(sys.argv[3]))))))",
      path,
      String(x),
      String(y),
    ]).toString(),
  );
}

async function setRotation(
  page: import("@playwright/test").Page,
  degrees: number,
) {
  const slider = page.getByRole("slider", { name: "Rotation (°)" });
  await slider.evaluate((element, value) => {
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    setValue?.call(element, String(value));
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }, degrees);
  await expect(slider).toHaveValue(String(degrees));
}

async function openCropImage(page: import("@playwright/test").Page) {
  page.setDefaultTimeout(5000);
  await page.goto("/#crop-image");
  await page.locator('input[type="file"]').setInputFiles({
    name: "320x200.png",
    mimeType: "image/png",
    buffer: source(),
  });
  await expect(page.locator(".crop-preview")).toBeVisible();
}

async function cropAspect(page: import("@playwright/test").Page) {
  return page.locator(".crop-selection").evaluate((selection) => {
    const width = Number.parseFloat((selection as HTMLElement).style.width);
    const height = Number.parseFloat((selection as HTMLElement).style.height);
    return (width / height) * (320 / 200);
  });
}

test("image crop offers selectable composition guides inside the crop frame", async ({
  page,
}) => {
  await openCropImage(page);
  const guide = page.getByLabel("Composition guide", { exact: true });
  await expect(guide).toHaveValue("thirds");
  await expect(page.locator(".crop-guide-overlay line")).toHaveCount(4);

  await guide.selectOption("grid");
  await expect(page.locator(".crop-guide-overlay line")).toHaveCount(6);
  await guide.selectOption("diagonal");
  await expect(page.locator(".crop-guide-overlay path")).toHaveCount(2);
  await guide.selectOption("triangles");
  await expect(page.locator(".crop-guide-overlay path")).toHaveCount(3);
  await guide.selectOption("golden-ratio");
  await expect(page.locator(".crop-guide-overlay line")).toHaveCount(4);
  await guide.selectOption("golden-spiral");
  await expect(page.locator(".crop-guide-overlay path")).toHaveCount(1);
  const spiralJoints = await page
    .locator(".crop-guide-overlay path")
    .evaluate((element) => {
      const path = element as SVGPathElement;
      const phi = (1 + Math.sqrt(5)) / 2;
      const radii = Array.from(
        { length: 11 },
        (_, index) => 100 / phi ** (index + 1),
      );
      let distance = 0;

      return radii.map((radius, index) => {
        distance += (Math.PI * radius) / 2;
        const nextRadius = radii[index + 1] ?? radius / phi;
        const offset = Math.min(0.25, radius / 20, nextRadius / 20);
        const before = path.getPointAtLength(distance - offset);
        const joint = path.getPointAtLength(distance);
        const after = path.getPointAtLength(distance + offset);
        const incoming = { x: joint.x - before.x, y: joint.y - before.y };
        const outgoing = { x: after.x - joint.x, y: after.y - joint.y };
        const beforeLength = Math.hypot(incoming.x, incoming.y);
        const afterLength = Math.hypot(outgoing.x, outgoing.y);
        return (
          (incoming.x * outgoing.x + incoming.y * outgoing.y) /
          (beforeLength * afterLength)
        );
      });
    });
  await page.screenshot({
    path: "validation/image-crop-golden-spiral.png",
    fullPage: true,
  });
  expect(
    spiralJoints.every((alignment) => alignment > 0.98),
    `Golden spiral joints should be tangent: ${JSON.stringify(spiralJoints)}`,
  ).toBe(true);
  await guide.selectOption("center");
  await expect(page.locator(".crop-guide-overlay line")).toHaveCount(2);
  await guide.selectOption("none");
  await expect(page.locator(".crop-guide-overlay")).toHaveCount(0);

  await guide.selectOption("thirds");
  const guideStrokes = await page
    .locator(".crop-guide-overlay line")
    .evaluateAll((lines) =>
      lines.map((line) => {
        const style = getComputedStyle(line);
        return {
          width: style.strokeWidth,
          vectorEffect: style.vectorEffect,
          dash: style.strokeDasharray,
        };
      }),
    );
  expect(guideStrokes.every((stroke) => stroke.width === "1px")).toBe(true);
  expect(
    guideStrokes.every(
      (stroke) => stroke.vectorEffect === "non-scaling-stroke",
    ),
  ).toBe(true);
  expect(guideStrokes.every((stroke) => stroke.dash === "none")).toBe(true);
});

test("eight crop handles preserve the selected aspect ratio", async ({
  page,
}) => {
  await openCropImage(page);
  await page
    .getByLabel("Crop aspect ratio", { exact: true })
    .selectOption("4:3");
  await expect(page.locator(".crop-handle")).toHaveCount(8);
  await expect(
    page.getByRole("button", { name: "Resize crop from top", exact: true }),
  ).toBeVisible();

  const before = await cropAspect(page);
  const handle = page.getByRole("button", {
    name: "Resize crop from top",
    exact: true,
  });
  const bounds = await handle.boundingBox();
  if (!bounds) throw new Error("Top crop handle is not visible.");

  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 20, { steps: 4 });
  await page.mouse.up();

  const after = await cropAspect(page);
  expect(after).toBeCloseTo(4 / 3, 2);
  expect(after).not.toBe(before);
});

test("image resize framing reuses the crop guide and eight handles", async ({
  page,
}) => {
  page.setDefaultTimeout(5000);
  await page.goto("/#resize-image");
  await page.locator('input[type="file"]').setInputFiles({
    name: "320x200.png",
    mimeType: "image/png",
    buffer: source(),
  });
  await page.getByLabel("Resize by", { exact: true }).selectOption("preset");

  await expect(page.locator(".crop-preview")).toBeVisible();
  await expect(
    page.getByLabel("Composition guide", { exact: true }),
  ).toHaveValue("thirds");
  await expect(page.locator(".crop-handle")).toHaveCount(8);
});

test("crop aspect ratio and composition guide share one row below the image", async ({
  page,
}) => {
  await openCropImage(page);
  const preview = await page.locator(".crop-preview").boundingBox();
  const ratio = await page
    .getByLabel("Crop aspect ratio", { exact: true })
    .boundingBox();
  const guide = await page
    .getByLabel("Composition guide", { exact: true })
    .boundingBox();

  if (!preview || !ratio || !guide)
    throw new Error("Crop controls or image preview are not visible.");
  expect(ratio.y).toBeGreaterThan(preview.y + preview.height);
  expect(Math.abs(ratio.y - guide.y)).toBeLessThanOrEqual(2);
});

test("crop rotation slider covers the source frame and exports rotated pixels", async ({
  page,
}) => {
  await openQuadrantImage(page, "/#crop-image");
  const preview = page.locator(".crop-preview");
  const before = await preview.boundingBox();
  const rotation = page.getByRole("slider", { name: "Rotation (°)" });
  await expect(rotation).toHaveAttribute("min", "-180");
  await expect(rotation).toHaveAttribute("max", "180");
  await expect(rotation).toHaveValue("0");
  await rotation.focus();
  await rotation.press("End");
  await expect(rotation).toHaveValue("180");
  await rotation.press("Home");
  await expect(rotation).toHaveValue("-180");
  await setRotation(page, 90);
  await page.screenshot({
    path: "validation/image-crop-rotation.png",
    fullPage: true,
  });
  const transform = await preview.locator("img").evaluate((image) => {
    const matrix = new DOMMatrix(getComputedStyle(image).transform);
    return [matrix.a, matrix.b, matrix.c, matrix.d];
  });
  const after = await preview.boundingBox();
  expect(transform[0]).toBeCloseTo(0, 5);
  expect(transform[1]).toBeCloseTo(1, 5);
  expect(transform[2]).toBeCloseTo(-1, 5);
  expect(transform[3]).toBeCloseTo(0, 5);
  expect(after?.width).toBe(before?.width);
  expect(after?.height).toBe(before?.height);
  expect(await downloadedPixel(page, "Download cropped image", 40, 40)).toEqual(
    [0, 0, 255],
  );
});

test("double-clicking the rotation slider resets it to zero", async ({
  page,
}) => {
  await openQuadrantImage(page, "/#crop-image");
  const slider = page.getByRole("slider", { name: "Rotation (°)" });
  await setRotation(page, 135);
  await slider.dblclick();
  await expect(slider).toHaveValue("0");
});

test("crop controls stay usable on a narrow dark viewport with reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openCropImage(page);
  await page.getByRole("button", { name: "Dark mode", exact: true }).click();

  const ratio = await page
    .getByLabel("Crop aspect ratio", { exact: true })
    .boundingBox();
  const guide = await page
    .getByLabel("Composition guide", { exact: true })
    .boundingBox();
  if (!ratio || !guide) throw new Error("Crop controls are not visible.");
  const layout = await page.evaluate(() => ({
    viewportWidth: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    imageTransition: getComputedStyle(
      document.querySelector(".crop-preview img")!,
    ).transitionDuration,
    theme: document.documentElement.className,
  }));
  expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth);
  expect(Math.abs(ratio.y - guide.y)).toBeLessThanOrEqual(2);
  expect(ratio.height).toBeGreaterThanOrEqual(44);
  expect(guide.height).toBeGreaterThanOrEqual(44);
  expect(layout.imageTransition).toBe("0s");
  expect(layout.theme).toContain("dark");
  await page.screenshot({
    path: "validation/image-crop-mobile-dark.png",
    fullPage: true,
  });
});

test("image resizer applies crop rotation to its exported output", async ({
  page,
}) => {
  await openQuadrantImage(page, "/#resize-image");
  await setRotation(page, 90);
  await page.getByRole("button", { name: "Resize image", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Download resized image", exact: true }),
  ).toBeVisible();
  expect(
    await downloadedPixel(page, "Download resized image", 270, 270),
  ).toEqual([0, 0, 255]);
});

test("rotation fills all four source-frame corners", async ({
  page,
}) => {
  await openQuadrantImage(page, "/#crop-image");
  await setRotation(page, 45);

  const downloadReady = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download cropped image", exact: true })
    .click();
  const file = await downloadReady;
  const path = await file.path();
  if (!path) throw new Error("The image download has no temporary path.");
  const alpha = JSON.parse(
    execFileSync("python3", [
      "-c",
      "from PIL import Image; import json,sys; im=Image.open(sys.argv[1]).convert('RGBA'); w,h=im.size; print(json.dumps([im.getpixel((x,y))[3] for x,y in [(0,0),(w-1,0),(0,h-1),(w-1,h-1)]]))",
      path,
    ]).toString(),
  );
  expect(alpha.every((value: number) => value > 0)).toBe(true);
});
