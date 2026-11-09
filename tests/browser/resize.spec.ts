import { test, expect, type Page } from "@playwright/test";
import path from "node:path";
import { execFileSync } from "node:child_process";

test("image and video show eight real, labelled resize handles instead of decorative dots", async ({
  page,
}) => {
  for (const kind of ["image", "video"]) {
    await page.goto(`/#${kind}`);
    await page
      .locator("input[type=file]")
      .setInputFiles(
        path.resolve(
          "tests/fixtures",
          kind === "image" ? "image.png" : "video.mp4",
        ),
      );
    await expect(page.locator("button.resize-handle")).toHaveCount(8);
    for (const name of [
      "top left",
      "top",
      "top right",
      "right",
      "bottom right",
      "bottom",
      "bottom left",
      "left",
    ]) {
      const handle = page.getByRole("button", {
        name: `Resize media ${name}`,
        exact: true,
      });
      await expect(handle).toBeVisible();
      const box = await handle.boundingBox();
      const previewZoom = await page
        .getByLabel("Preview zoom (%)", { exact: true })
        .inputValue();
      if (previewZoom === "100") {
        expect(box!.width).toBeGreaterThanOrEqual(24);
        expect(box!.height).toBeGreaterThanOrEqual(24);
      } else {
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }
    }
  }
});

const directions = [
  ["nw", -1, -1],
  ["n", 0, -1],
  ["ne", 1, -1],
  ["e", 1, 0],
  ["se", 1, 1],
  ["s", 0, 1],
  ["sw", -1, 1],
  ["w", -1, 0],
] as const;
async function number(page: Page, label: string, value: number) {
  const field = page.getByLabel(label, { exact: true });
  await field.fill(String(value));
  await field.blur();
}
async function geometry(page: Page) {
  return Promise.all(
    ["Position X (px)", "Position Y (px)", "Width (px)", "Height (px)"].map(
      async (name) =>
        Number(await page.getByLabel(name, { exact: true }).inputValue()),
    ),
  );
}
for (const kind of ["image", "video"]) {
  test(`${kind}: all eight native resize handles change actual exported PNG pixels`, async ({
    page,
  }) => {
    await page.goto(`/#${kind}`);
    await page
      .locator("input[type=file]")
      .setInputFiles(
        path.resolve(
          "tests/fixtures",
          kind === "image" ? "image.png" : "video.mp4",
        ),
      );
    await page.getByRole("button", { name: "Magnet", exact: true }).click();
    await number(page, "Width (px)", 200);
    await number(page, "Height (px)", 100);
    await number(page, "Position X (px)", 60);
    await number(page, "Position Y (px)", 40);
    for (const [handle, sx, sy] of directions) {
      const control = page.locator(`[data-resize-handle="${handle}"]`);
      await control.scrollIntoViewIfNeeded();
      const c = (await control.boundingBox())!,
        f = (await page.locator(".canvas-frame").boundingBox())!,
        x = c.x + c.width / 2,
        y = c.y + c.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(
        x + (sx * 20 * f.width) / 320,
        y + (sy * 10 * f.height) / 180,
        { steps: 4 },
      );
      await page.mouse.up();
      await expect
        .poll(async () => (await geometry(page)).map(Math.round))
        .toEqual([
          sx < 0 ? 40 : 60,
          sy < 0 ? 30 : 40,
          sx ? 220 : 200,
          sy ? 110 : 100,
        ]);
      const pending = page.waitForEvent("download");
      await page
        .getByRole("button", {
          name: kind === "image" ? "Export file" : "Save frame at 0.000s",
          exact: true,
        })
        .click();
      const result = await pending,
        output = (await result.path())!;
      const actual = JSON.parse(
        execFileSync(
          "python3",
          [
            "-c",
            "from PIL import Image; import sys,json; im=Image.open(sys.argv[1]).convert('RGBA'); print(json.dumps({'size':im.size,'bounds':im.getchannel('A').getbbox()}))",
            output,
          ],
          { encoding: "utf8" },
        ),
      );
      expect(actual).toEqual({
        size: [320, 180],
        bounds: [
          sx < 0 ? 40 : 60,
          sy < 0 ? 30 : 40,
          sx > 0 ? 280 : 260,
          sy > 0 ? 150 : 140,
        ],
      });
      await page.getByRole("button", { name: "Undo", exact: true }).click();
      await expect.poll(() => geometry(page)).toEqual([60, 40, 200, 100]);
    }
  });

  test(`${kind}: native mouse resizes all eight directions, anchored at free and rotated/locked states, with single undo`, async ({
    page,
  }) => {
    await page.goto(`/#${kind}`);
    await page
      .locator("input[type=file]")
      .setInputFiles(
        path.resolve(
          "tests/fixtures",
          kind === "image" ? "image.png" : "video.mp4",
        ),
      );
    await page.getByRole("button", { name: "Magnet", exact: true }).click();
    await number(page, "Width (px)", 200);
    await number(page, "Height (px)", 112.5);
    await number(page, "Position X (px)", 60);
    await number(page, "Position Y (px)", 33.75);
    await page
      .getByRole("button", { name: "Zoom out preview", exact: true })
      .click();
    for (const [rotation, locked] of [
      [0, false],
      [13.7, true],
    ] as const) {
      await number(page, "Rotation (°)", rotation);
      if (locked)
        await page.getByRole("switch", { name: "Lock aspect ratio" }).click();
      for (const [handle, sx, sy] of directions) {
        const control = page.locator(`[data-resize-handle="${handle}"]`);
        await control.scrollIntoViewIfNeeded();
        const c = (await control.boundingBox())!,
          frame = (await page.locator(".canvas-frame").boundingBox())!;
        const before = await geometry(page),
          angle = (rotation * Math.PI) / 180;
        // Local +10% of each dragged axis; ratio-locked sides grow the other axis symmetrically.
        const lx = sx * 20,
          ly = sy * 11.25;
        await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
        await page.mouse.down();
        await page.mouse.move(
          c.x +
            c.width / 2 +
            ((lx * Math.cos(angle) - ly * Math.sin(angle)) * frame.width) / 320,
          c.y +
            c.height / 2 +
            ((lx * Math.sin(angle) + ly * Math.cos(angle)) * frame.height) /
              180,
          { steps: 4 },
        );
        await page.mouse.up();
        await expect
          .poll(async () =>
            Number(
              await page.getByLabel("Width (px)", { exact: true }).inputValue(),
            ),
          )
          .toBeCloseTo(sx || locked ? 220 : 200, 2);
        await expect
          .poll(async () =>
            Number(
              await page
                .getByLabel("Height (px)", { exact: true })
                .inputValue(),
            ),
          )
          .toBeCloseTo(sy || locked ? 123.75 : 112.5, 2);
        const [x, y, w, h] = await geometry(page);
        expect(w, handle).toBeCloseTo(sx || locked ? 220 : 200, 2);
        expect(h, handle).toBeCloseTo(sy || locked ? 123.75 : 112.5, 2);
        // Independently compute the opposite corner/midpoint in output coordinates.
        const ax = (1 - sx) / 2,
          ay = (1 - sy) / 2;
        const oldX =
          60 +
          100 +
          Math.cos(angle) * (ax - 0.5) * 200 -
          Math.sin(angle) * (ay - 0.5) * 112.5;
        const oldY =
          33.75 +
          56.25 +
          Math.sin(angle) * (ax - 0.5) * 200 +
          Math.cos(angle) * (ay - 0.5) * 112.5;
        expect(
          x +
            w / 2 +
            Math.cos(angle) * (ax - 0.5) * w -
            Math.sin(angle) * (ay - 0.5) * h,
        ).toBeCloseTo(oldX, 2);
        expect(
          y +
            h / 2 +
            Math.sin(angle) * (ax - 0.5) * w +
            Math.cos(angle) * (ay - 0.5) * h,
        ).toBeCloseTo(oldY, 2);
        await page.getByRole("button", { name: "Undo", exact: true }).click();
        await expect
          .poll(async () =>
            (await geometry(page)).map((v) => Math.round(v * 1000)),
          )
          .toEqual(before.map((v) => Math.round(v * 1000)));
      }
    }
  });
}

test("resize handles accept keyboard arrows without moving the parent box", async ({
  page,
}) => {
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/image.png"));
  const west = page.getByRole("button", {
    name: "Resize media left",
    exact: true,
  });
  await west.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => geometry(page)).toEqual([1, 0, 319, 180]);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByLabel("Width (px)", { exact: true })).toHaveValue(
    "320",
  );
});

test("native touch resizes every handle; cancellation restores geometry and each committed drag takes one undo", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    await page.goto("http://127.0.0.1:4174/#image");
    await page
      .locator("input[type=file]")
      .setInputFiles(path.resolve("tests/fixtures/image.png"));
    await page.getByRole("button", { name: "Magnet", exact: true }).click();
    await page
      .getByRole("button", { name: "Zoom out preview", exact: true })
      .click();
    const cdp = await context.newCDPSession(page);
    const touch = async (
      type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel",
      x?: number,
      y?: number,
    ) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: x === undefined ? [] : [{ x, y: y! }],
      });
    for (const [handle, sx, sy] of directions) {
      const control = page.locator(`[data-resize-handle="${handle}"]`);
      await control.scrollIntoViewIfNeeded();
      const c = (await control.boundingBox())!,
        frame = (await page.locator(".canvas-frame").boundingBox())!,
        x = c.x + c.width / 2,
        y = c.y + c.height / 2;
      // Shrink into the viewport so every target stays visible on the narrow canvas.
      const nx = x - (sx * 32 * frame.width) / 320,
        ny = y - (sy * 18 * frame.height) / 180;
      await touch("touchStart", x, y);
      await touch("touchMove", nx, ny);
      await touch("touchCancel");
      await expect.poll(() => geometry(page)).toEqual([0, 0, 320, 180]);
      await touch("touchStart", x, y);
      await touch("touchMove", nx, ny);
      await touch("touchEnd");
      const expected = [
        sx < 0 ? 32 : 0,
        sy < 0 ? 18 : 0,
        sx ? 288 : 320,
        sy ? 162 : 180,
      ];
      await expect
        .poll(async () => (await geometry(page)).map(Math.round))
        .toEqual(expected);
      await page.getByRole("button", { name: "Undo", exact: true }).click();
      await expect.poll(() => geometry(page)).toEqual([0, 0, 320, 180]);
    }
    await page.screenshot({
      path: path.resolve("validation/qa-eight-handles-touch-390.png"),
      fullPage: true,
    });
  } finally {
    await context.close();
  }
});
