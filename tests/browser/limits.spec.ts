import { test, expect } from "@playwright/test";
import path from "node:path";
test("linked video import cannot cross 24 clips and failed import preserves prior project", async ({
  page,
}) => {
  await page.goto("/#video");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("validation/resource-fixtures/long.wav"));
  await expect(page.locator(".timeline-clip")).toHaveCount(1);
  for (let i = 1; i <= 22; i++) {
    const t = page.getByLabel("Playhead (HH:MM:SS)", { exact: true });
    await t.fill(String(i));
    await t.blur();
    await page
      .getByRole("button", { name: "Split at playhead", exact: true })
      .click();
    await page.locator(".timeline-clip").nth(i).click();
  }
  await expect(page.locator(".timeline-clip")).toHaveCount(23);
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/video.mp4"));
  await expect(page.locator(".editor-status")).toContainText("24 clips", {
    timeout: 3000,
  });
  await expect(page.locator(".timeline-clip")).toHaveCount(23);
  await expect(page.locator(".asset-row")).toHaveCount(1);
  const t = page.getByLabel("Playhead (HH:MM:SS)", { exact: true });
  await t.fill("23");
  await t.blur();
  await page
    .getByRole("button", { name: "Split at playhead", exact: true })
    .click();
  await expect(page.locator(".timeline-clip")).toHaveCount(24);
  await page.locator(".timeline-clip").last().click();
  await t.fill("24");
  await t.blur();
  await expect(
    page.getByRole("button", { name: "Split at playhead", exact: true }),
  ).toBeDisabled();
});
