import { test, expect } from "@playwright/test";
import path from "node:path";

test("dragging comparison line and grip moves the divider without native image dragging", async ({
  page,
}) => {
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/image.png"));
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  const stage = page.locator(".compare"),
    range = page.getByRole("dialog").getByRole("slider");
  await stage.evaluate((el) => {
    (window as any).imageDrags = 0;
    el.addEventListener("dragstart", () => {
      (window as any).imageDrags++;
    });
  });
  const box = (await stage.boundingBox())!;
  for (const fractionY of [0.5, 0.15]) {
    const fractionX = Number(await range.inputValue()) / 100;
    const x = box.x + box.width * fractionX,
      y = box.y + box.height * fractionY;
    await page.mouse.move(x, y);
    await page.mouse.down();
    const next = fractionX === 0.5 ? 0.8 : 0.25;
    await page.mouse.move(box.x + box.width * next, y, { steps: 8 });
    await page.mouse.up();
    expect(Number(await range.inputValue())).toBeCloseTo(next * 100, 0);
    expect(await page.evaluate(() => (window as any).imageDrags)).toBe(0);
  }
  await range.focus();
  await page.keyboard.press("Home");
  await expect(range).toHaveValue("0");
  await page.keyboard.press("ArrowRight");
  await expect(range).toHaveValue("1");
  await page.keyboard.press("End");
  await expect(range).toHaveValue("100");
});

test("touch comparison grip captures movement, clamps to stage, and cancel restores its previous position", async ({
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
    await page.getByRole("button", { name: "Compare", exact: true }).click();
    const stage = page.locator(".compare"),
      range = page.getByRole("dialog").getByRole("slider");
    const b = (await stage.boundingBox())!,
      y = b.y + b.height / 2;
    const cdp = await context.newCDPSession(page);
    const touch = async (
      type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel",
      x?: number,
    ) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: x === undefined ? [] : [{ x, y }],
      });
    await touch("touchStart", b.x + b.width * 0.5);
    await touch("touchMove", b.x + b.width * 0.8);
    await expect
      .poll(async () => Number(await range.inputValue()))
      .toBeCloseTo(80, 0);
    await touch("touchEnd");
    await touch("touchStart", b.x + b.width * 0.8);
    await touch("touchMove", b.x + b.width * 0.2);
    await touch("touchCancel");
    await expect
      .poll(async () => Number(await range.inputValue()))
      .toBeCloseTo(80, 0);
    await touch("touchStart", b.x + b.width * 0.8);
    await touch("touchMove", b.x - 5);
    await touch("touchEnd");
    await expect(range).toHaveValue("0");
    await page.screenshot({
      path: path.resolve("validation/qa-compare-touch-390.png"),
    });
  } finally {
    await context.close();
  }
});
