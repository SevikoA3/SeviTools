import { test, expect } from "@playwright/test";
import path from "node:path";
const input = (file: string) => path.resolve("tests/fixtures", file);
test("audio clock advances during playback, pause and seek resume use one clock", async ({
  page,
}) => {
  await page.goto("/#audio");
  await page.locator("input[type=file]").setInputFiles(input("voice.wav"));
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect
    .poll(async () =>
      Number(await page.getByLabel("Seek timeline").inputValue()),
    )
    .toBeGreaterThan(0.2);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  const paused = Number(await page.getByLabel("Seek timeline").inputValue());
  await page.getByLabel("Playhead (HH:MM:SS)").fill("3");
  await page.getByLabel("Playhead (HH:MM:SS)").blur();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect
    .poll(async () =>
      Number(await page.getByLabel("Seek timeline").inputValue()),
    )
    .toBeGreaterThan(3.2);
  expect(paused).toBeGreaterThan(0.1);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
});
test("JPEG frame selection does not disable video export; save stays available on phone", async ({
  page,
}) => {
  await page.goto("/#video");
  await page.locator("input[type=file]").setInputFiles(input("video.mp4"));
  await expect(page.getByLabel("Frame format")).toBeVisible();
  await page.getByLabel("Frame format").selectOption("image/jpeg");
  await expect(
    page.getByRole("button", { name: "Export file", exact: true }),
  ).toBeEnabled();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("button", { name: "Save project" }),
  ).toBeVisible();
});
test("synthetic touch pointer transform and keyboard movement commit project coordinates", async ({
  page,
}) => {
  await page.goto("/#image");
  await page.locator("input[type=file]").setInputFiles(input("image.png"));
  const box = page.getByRole("button", {
    name: "Move media with the arrow keys",
  });
  await box.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByLabel("Position X (px)")).toHaveValue("1");
  const r = await box.boundingBox();
  if (!r) throw new Error("No transform box");
  await box.dispatchEvent("pointerdown", {
    clientX: r.x + 50,
    clientY: r.y + 50,
    pointerId: 2,
    pointerType: "touch",
    isPrimary: true,
  });
  await box.dispatchEvent("pointermove", {
    clientX: r.x + 70,
    clientY: r.y + 60,
    pointerId: 2,
    pointerType: "touch",
    isPrimary: true,
  });
  await box.dispatchEvent("pointerup", {
    clientX: r.x + 70,
    clientY: r.y + 60,
    pointerId: 2,
    pointerType: "touch",
    isPrimary: true,
  });
  await expect(page.getByLabel("Position X (px)")).not.toHaveValue("1");
});
