import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";

const fixture = (name: string) => path.resolve("tests/fixtures", name);
const evidence = (name: string) => path.resolve("validation", name);
async function number(page: Page, label: string, value: string) {
  await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByLabel(label, { exact: true }).blur();
}
async function waitForPixels(page: Page) {
  await expect
    .poll(() =>
      page
        .locator(".canvas-frame canvas")
        .evaluate((canvas: HTMLCanvasElement) => {
          if (!canvas.width || !canvas.height) return false;
          const rgba = canvas
            .getContext("2d")!
            .getImageData(0, 0, canvas.width, canvas.height).data;
          return rgba.some((value, i) => i % 4 === 3 && value > 0);
        }),
    )
    .toBe(true);
}

test("transport controls share one baseline, empty controls are disabled, and narrow image toolbar does not overflow", async ({
  page,
}) => {
  // Each navigation intentionally discards this test's fixture after its screenshot.
  page.on("dialog", (dialog) => dialog.accept());
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/#video");
    await expect(
      page.getByRole("button", { name: "Play", exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByLabel("Playhead (HH:MM:SS)", { exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByLabel("Seek timeline", { exact: true }),
    ).toBeDisabled();
    await page.locator("input[type=file]").setInputFiles(fixture("video.mp4"));
    await waitForPixels(page);
    const play = await page
      .getByRole("button", { name: "Play", exact: true })
      .boundingBox();
    const time = await page
      .getByLabel("Playhead (HH:MM:SS)", { exact: true })
      .boundingBox();
    expect(
      Math.abs(play!.y + play!.height - time!.y - time!.height),
      `transport alignment at ${width}px`,
    ).toBeLessThanOrEqual(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `video overflow at ${width}px`,
    ).toBe(true);
    await page.screenshot({
      path: evidence(`qa-video-${width}-light.png`),
      fullPage: true,
    });
    await page.goto("/#image");
    await page.locator("input[type=file]").setInputFiles(fixture("image.png"));
    await waitForPixels(page);
    await page.screenshot({
      path: evidence(`qa-image-${width}-light.png`),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `image overflow at ${width}px`,
    ).toBe(true);
    const toolbar = page.locator(".preview-toolbar");
    expect(
      await toolbar.evaluate((el) => el.scrollWidth <= el.clientWidth),
      `image toolbar overflow at ${width}px`,
    ).toBe(true);
  }
});

test("canvas magnet snaps native drag, Alt bypasses it, numeric edits remain precise, and one undo reverts a whole drag", async ({
  page,
}) => {
  await page.goto("/#image");
  await page.locator("input[type=file]").setInputFiles(fixture("image.png"));
  const magnet = page.getByRole("button", { name: "Magnet", exact: true });
  await expect(magnet).toHaveAttribute("aria-pressed", "true");
  const box = page.getByRole("button", {
    name: "Move media with the arrow keys",
  });
  const bounds = await box.boundingBox();
  const x = bounds!.x + bounds!.width / 2,
    y = bounds!.y + bounds!.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 5, y + 5, { steps: 3 });
  await expect(page.locator(".snap-guide")).toHaveCount(2);
  await page.mouse.up();
  await expect(page.getByLabel("Position X (px)", { exact: true })).toHaveValue(
    "0",
  );
  await page.keyboard.down("Alt");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 5, y + 5, { steps: 3 });
  await page.mouse.up();
  await page.keyboard.up("Alt");
  await expect
    .poll(async () =>
      Number(
        await page.getByLabel("Position X (px)", { exact: true }).inputValue(),
      ),
    )
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByLabel("Position X (px)", { exact: true })).toHaveValue(
    "0",
  );
  await number(page, "Position X (px)", "13.7");
  await expect(page.getByLabel("Position X (px)", { exact: true })).toHaveValue(
    "13.7",
  );
  await magnet.focus();
  await page.keyboard.press("s");
  await expect(magnet).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(magnet).toHaveAttribute("aria-pressed", "false");
});

test("timeline magnet snaps audio to playhead, cancel discards live movement, and trim commits once", async ({
  page,
}) => {
  await page.goto("/#audio");
  await page.locator("input[type=file]").setInputFiles(fixture("voice.wav"));
  await number(page, "Playhead (HH:MM:SS)", "3");
  const clip = page.locator(".timeline-clip");
  await clip.scrollIntoViewIfNeeded();
  const b = await clip.boundingBox(),
    x = b!.x + 90,
    y = b!.y + 20;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 103, y, { steps: 4 });
  await expect(page.locator(".timeline-snap")).toContainText("3.000 s");
  await page.mouse.up();
  await expect(
    page.getByLabel("Timeline start (s)", { exact: true }),
  ).toHaveValue("3");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(
    page.getByLabel("Timeline start (s)", { exact: true }),
  ).toHaveValue("0");
  await clip.dispatchEvent("pointerdown", { pointerId: 9, clientX: 200 });
  await clip.dispatchEvent("pointermove", { pointerId: 9, clientX: 272 });
  await clip.dispatchEvent("pointercancel", { pointerId: 9 });
  await expect(
    page.getByLabel("Timeline start (s)", { exact: true }),
  ).toHaveValue("0");
  await expect(clip).toHaveCSS("left", "0px");
  const trim = page.getByRole("button", {
    name: "Trim clip end",
    exact: true,
  });
  await trim.scrollIntoViewIfNeeded();
  const t = await trim.boundingBox();
  await page.mouse.move(t!.x + 22, t!.y + 22);
  await page.mouse.down();
  await page.mouse.move(t!.x + 22 - 103, t!.y + 22, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByLabel("Source out (s)", { exact: true })).toHaveValue(
    "3",
  );
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByLabel("Source out (s)", { exact: true })).toHaveValue(
    "6",
  );
});

test("comparison modal contains focus, ignores editor shortcuts, closes with Escape and restores focus", async ({
  page,
}) => {
  await page.goto("/#image");
  await page.locator("input[type=file]").setInputFiles(fixture("image.png"));
  const open = page.getByRole("button", { name: "Compare", exact: true });
  await open.click();
  const dialog = page.getByRole("dialog", { name: "Image comparison" });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 6; i++) {
    expect(
      await dialog.evaluate((el) => el.contains(document.activeElement)),
    ).toBe(true);
    await page.keyboard.press("Tab");
  }
  await page
    .getByRole("button", { name: "Close comparison", exact: true })
    .focus();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("slider")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Close comparison", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("s");
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(open).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Magnet", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("native emulated touch moves media and pointer cancellation restores the project", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  try {
    await page.goto("http://127.0.0.1:4174/#image");
    await page.locator("input[type=file]").setInputFiles(fixture("image.png"));
    await waitForPixels(page);
    await page.getByRole("button", { name: "Magnet", exact: true }).click();
    const box = page.getByRole("button", {
      name: "Move media with the arrow keys",
    });
    await box.scrollIntoViewIfNeeded();
    const b = await box.boundingBox(),
      x = b!.x + b!.width / 2,
      y = b!.y + b!.height / 2;
    const cdp = await context.newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x + 20, y: y + 10 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect
      .poll(async () =>
        Number(
          await page
            .getByLabel("Position X (px)", { exact: true })
            .inputValue(),
        ),
      )
      .toBeGreaterThan(20);
    const committed = await page
      .getByLabel("Position X (px)", { exact: true })
      .inputValue();
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: x + 20, y: y + 10 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x + 40, y: y + 20 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchCancel",
      touchPoints: [],
    });
    await expect(
      page.getByLabel("Position X (px)", { exact: true }),
    ).toHaveValue(committed);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(
      page.getByLabel("Position X (px)", { exact: true }),
    ).toHaveValue("0");
  } finally {
    await context.close();
  }
});

test("full-resolution odd image dimensions are preserved on import and export", async ({
  page,
}) => {
  const source = execFileSync("python3", [
    "-c",
    "from PIL import Image; import sys; Image.new('RGB',(2001,1003),(20,80,160)).save(sys.stdout.buffer,format='PNG')",
  ]);
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "odd.png", mimeType: "image/png", buffer: source });
  await expect(page.getByLabel("Width (px)", { exact: true })).toHaveValue(
    "2001",
  );
  await expect(page.getByLabel("Height (px)", { exact: true })).toHaveValue(
    "1003",
  );
  const result = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const file = await result;
  await file.saveAs(fixture("odd-export.png"));
  const size = execFileSync(
    "python3",
    [
      "-c",
      "from PIL import Image; import sys,json; print(json.dumps(Image.open(sys.argv[1]).size))",
      fixture("odd-export.png"),
    ],
    { encoding: "utf8" },
  );
  expect(JSON.parse(size)).toEqual([2001, 1003]);
});

test("dark editor and comparison retain controls down to a 320 CSS pixel viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/#image");
  await page.locator("input[type=file]").setInputFiles(fixture("image.png"));
  await waitForPixels(page);
  await page.getByRole("button", { name: "Dark mode", exact: true }).click();
  await number(page, "Rotation (°)", "13.7");
  await page.screenshot({
    path: evidence("qa-image-dark-1280.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Image comparison" }),
  ).toBeVisible();
  await page.screenshot({ path: evidence("qa-compare-dark.png") });
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Export file", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.setViewportSize({ width: 320, height: 720 });
  await page.screenshot({
    path: evidence("qa-image-dark-320.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
