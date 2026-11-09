import { expect, test } from "@playwright/test";
import path from "node:path";

for (const route of ["compress", "video"]) {
  test(`${route}: leaving during decode closes late bitmaps and stops further imports`, async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const nativeDecode = window.createImageBitmap.bind(window);
      const nativeCreate = URL.createObjectURL.bind(URL);
      const counts = { decodes: 0, closes: 0, urls: 0 };
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      Object.assign(window, {
        lifecycleCounts: counts,
        releaseDecode: release,
      });
      window.createImageBitmap = (async (
        ...args: Parameters<typeof createImageBitmap>
      ) => {
        counts.decodes++;
        await gate;
        const bitmap = await nativeDecode(...args);
        const close = bitmap.close.bind(bitmap);
        bitmap.close = () => {
          counts.closes++;
          close();
        };
        return bitmap;
      }) as typeof createImageBitmap;
      URL.createObjectURL = (blob) => {
        counts.urls++;
        return nativeCreate(blob);
      };
    });
    await page.goto(`/#${route}`);
    if (route === "compress") {
      await page
        .locator('input[type="file"]')
        .setInputFiles(path.resolve("tests/fixtures/image.png"));
    } else {
      const data = await page.evaluateHandle(() => {
        const canvas = document.createElement("canvas");
        canvas.width = 32;
        canvas.height = 20;
        const bytes = Uint8Array.from(
          atob(canvas.toDataURL().split(",")[1]),
          (c) => c.charCodeAt(0),
        );
        const data = new DataTransfer();
        for (const name of ["first.png", "second.png"])
          data.items.add(new File([bytes], name, { type: "image/png" }));
        return data;
      });
      const lane = page.locator(
        '.timeline-row[data-track-kind="video"] .track-lane',
      );
      const box = (await lane.boundingBox())!;
      await lane.dispatchEvent("drop", {
        dataTransfer: data,
        clientX: box.x,
        clientY: box.y + 20,
      });
      await data.dispose();
    }
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as unknown as { lifecycleCounts: { decodes: number } })
              .lifecycleCounts.decodes,
        ),
      )
      .toBe(1);
    page.once("dialog", (dialog) => dialog.accept());
    await page
      .getByRole("button", { name: "Back to tools", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Tools for your media." }),
    ).toBeVisible();
    await page.evaluate(() =>
      (window as unknown as { releaseDecode: () => void }).releaseDecode(),
    );
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as unknown as { lifecycleCounts: { closes: number } })
              .lifecycleCounts.closes,
        ),
      )
      .toBe(1);
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { lifecycleCounts: object }).lifecycleCounts,
      ),
    ).toEqual({ decodes: 1, closes: 1, urls: 0 });
  });
}
