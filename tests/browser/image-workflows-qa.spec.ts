import { expect, test } from "@playwright/test";
import path from "node:path";

for (const route of ["compress", "batch-convert"]) {
  test(`${route}: keyboard, themes, narrow reflow and drop feedback`, async ({
    page,
  }) => {
    await page.goto(`/#${route}`);
    await page
      .locator('input[type="file"]')
      .setInputFiles(path.resolve("tests/fixtures/image.png"));
    if (route === "compress") {
      await expect(
        page.getByLabel("Compression format", { exact: true }),
      ).toBeEnabled();
      await page
        .getByLabel("Compression mode", { exact: true })
        .selectOption("target");
      await page.getByLabel("Target size (KiB)", { exact: true }).focus();
      await page.keyboard.press("Control+a");
      await page.keyboard.type("100");
      await page.keyboard.press("Tab");
      await expect(
        page.getByLabel("Compression width (px)", { exact: true }),
      ).toBeFocused();
      await page
        .getByRole("button", { name: "Estimate size", exact: true })
        .click();
      await expect(
        page.getByRole("button", {
          name: "Download compressed image",
          exact: true,
        }),
      ).toBeEnabled();
    } else {
      await page
        .getByRole("button", { name: "Convert pending files", exact: true })
        .focus();
      await page.keyboard.press("Enter");
      await expect(page.locator(".editor-status")).toContainText("1 ready");
    }
    for (const theme of ["light", "dark"]) {
      if (theme === "dark")
        await page
          .getByRole("button", { name: "Dark mode", exact: true })
          .click();
      for (const width of [1440, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ reducedMotion: "reduce" });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        const small = await page
          .locator(
            "main button:visible, main input:visible, main select:visible",
          )
          .evaluateAll((elements) =>
            elements
              .filter((e) => e.getBoundingClientRect().height < 44)
              .map((e) => e.outerHTML),
          );
        expect(small).toEqual([]);
        if (width === 1440 || width === 320)
          await page.screenshot({
            path: `validation/${route}-${theme}-${width}.png`,
            fullPage: true,
          });
      }
    }
    const area = page.locator(
      route === "compress" ? ".compression-source" : ".batch-drop-area",
    );
    const data = await page.evaluateHandle(() => {
      const data = new DataTransfer();
      data.items.add(new File(["x"], "test.png", { type: "image/png" }));
      return data;
    });
    await area.dispatchEvent("dragenter", { dataTransfer: data });
    await expect(area).toHaveClass(/drag-active/);
    await area.dispatchEvent("dragleave", { dataTransfer: data });
    await expect(area).not.toHaveClass(/drag-active/);
    await data.dispose();
  });
}

test("new image workflows encode while offline after the shell is cached", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true);
  await context.setOffline(true);
  for (const route of ["compress", "batch-convert"]) {
    if (route === "batch-convert")
      page.once("dialog", (dialog) => dialog.accept());
    await page.goto(`/#${route}`);
    await expect(page).toHaveURL(new RegExp(`#${route}$`));
    await page
      .locator('input[type="file"]')
      .setInputFiles(path.resolve("tests/fixtures/image.png"));
    if (route === "compress") {
      await expect(
        page.getByLabel("Compression format", { exact: true }),
      ).toBeEnabled();
      await page
        .getByRole("button", { name: "Estimate size", exact: true })
        .click();
      await expect(
        page.getByRole("button", {
          name: "Download compressed image",
          exact: true,
        }),
      ).toBeEnabled();
    } else {
      await page
        .getByRole("button", { name: "Convert pending files", exact: true })
        .click();
      await expect(page.locator(".editor-status")).toContainText("1 ready");
    }
  }
});
