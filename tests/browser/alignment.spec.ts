import { test, expect } from "@playwright/test";
import path from "node:path";

test("image toolbar centers its contents and comparison close action is flush right with a centered divider grip", async ({
  page,
}) => {
  for (const theme of ["light", "dark"])
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/#image");
      await page
        .locator("input[type=file]")
        .setInputFiles(path.resolve("tests/fixtures/image.png"));
      await page.evaluate(
        (theme) =>
          document.documentElement.classList.toggle("dark", theme === "dark"),
        theme,
      );
      await expect(page.getByLabel("Width (px)", { exact: true })).toHaveValue(
        "320",
      );
      const magnet = (await page
        .getByRole("button", { name: "Magnet", exact: true })
        .boundingBox())!;
      const hint = (await page
        .locator(".preview-toolbar > .small")
        .boundingBox())!;
      const compare = (await page
        .getByRole("button", { name: "Compare", exact: true })
        .boundingBox())!;
      expect(
        Math.abs(magnet.y + magnet.height / 2 - compare.y - compare.height / 2),
      ).toBeLessThanOrEqual(1);
      if (width <= 520) {
        expect(hint.width).toBeGreaterThan(200);
        expect(hint.y).toBeGreaterThanOrEqual(magnet.y + magnet.height);
        expect(hint.height).toBeLessThan(25);
      } else
        expect(
          Math.abs(magnet.y + magnet.height / 2 - hint.y - hint.height / 2),
        ).toBeLessThanOrEqual(1);
      const icon = (await page
        .locator(".preview-toolbar > .small svg")
        .boundingBox())!;
      expect(
        Math.abs(icon.y + icon.height / 2 - hint.y - hint.height / 2),
      ).toBeLessThanOrEqual(1);
      await page.getByRole("button", { name: "Compare", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Image comparison" }),
        header = dialog.locator(".panel-head");
      const h = (await header.boundingBox())!,
        close = (await page
          .getByRole("button", { name: "Close comparison", exact: true })
          .boundingBox())!;
      expect(
        Math.abs(h.x + h.width - close.x - close.width),
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(h.y + h.height / 2 - close.y - close.height / 2),
      ).toBeLessThanOrEqual(1);
      const stage = (await dialog.locator(".compare").boundingBox())!,
        grip = (await dialog.locator(".compare-line svg").boundingBox())!;
      expect(
        Math.abs(stage.x + stage.width / 2 - grip.x - grip.width / 2),
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(stage.y + stage.height / 2 - grip.y - grip.height / 2),
      ).toBeLessThanOrEqual(1);
      expect(close.width).toBeGreaterThanOrEqual(44);
      expect(close.height).toBeGreaterThanOrEqual(44);
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      await expect
        .poll(() =>
          dialog
            .locator("img")
            .evaluateAll((images) =>
              images.every((img) => (img as HTMLImageElement).complete),
            ),
        )
        .toBe(true);
      await page.screenshot({
        path: path.resolve(
          `validation/qa-compare-aligned-${theme}-${width}.png`,
        ),
      });
      await page.keyboard.press("Escape");
      await page.screenshot({
        path: path.resolve(
          `validation/qa-handles-aligned-${theme}-${width}.png`,
        ),
        fullPage: true,
      });
    }
});
