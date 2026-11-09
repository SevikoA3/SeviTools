import { test, expect } from "@playwright/test";
import path from "node:path";
import { writeFile } from "node:fs/promises";

// The default headless browser hides scrollbars, which concealed the reported
// ResizeObserver feedback loop. Exercise real, space-consuming gutters.
test.use({
  launchOptions: {
    executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
    args: [
      "--no-sandbox",
      "--disable-features=OverlayScrollbar,OverlayScrollbars",
    ],
    ignoreDefaultArgs: ["--hide-scrollbars"],
  },
});

for (const kind of ["video", "image"]) {
  test(`${kind}: preview stays stable with classic scrollbars at fit and zoom`, async ({
    page,
  }) => {
    await page.goto(`/#${kind}`);
    await page
      .locator("input[type=file]")
      .setInputFiles(
        path.resolve(
          "tests/fixtures",
          kind === "video" ? "video.mp4" : "image.png",
        ),
      );
    await expect(page.locator(".canvas-frame canvas")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const gutter = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.cssText =
        "position:fixed;left:-1000px;width:100px;height:100px;overflow:scroll";
      document.body.append(probe);
      const size = probe.offsetWidth - probe.clientWidth;
      probe.remove();
      return size;
    });
    expect(
      gutter,
      "This regression must run with non-overlay scrollbars",
    ).toBeGreaterThan(0);

    const evidence: object[] = [];
    const sample = async (state: string, fit = false) => {
      const result = await page.evaluate(async () => {
        const stage = document.querySelector<HTMLElement>(".preview-stage")!;
        const frameElement =
          document.querySelector<HTMLElement>(".canvas-frame")!;
        // Allow the import/viewport/zoom transaction to settle, then observe
        // consecutive frames. An alternating layout cannot hide in an average.
        for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame);
        const samples: number[][] = [];
        for (let i = 0; i < 64; i++) {
          await new Promise(requestAnimationFrame);
          const r = frameElement.getBoundingClientRect();
          samples.push([
            r.x,
            r.y,
            r.width,
            r.height,
            stage.clientWidth,
            stage.clientHeight,
            stage.scrollWidth,
            stage.scrollHeight,
          ]);
        }
        const spreads = samples[0].map((_, column) => {
          const values = samples.map((row) => row[column]);
          return Math.max(...values) - Math.min(...values);
        });
        return {
          spreads,
          samples,
        };
      });
      evidence.push({
        viewport: page.viewportSize(),
        state,
        gutter,
        ...result,
      });
      await writeFile(
        path.resolve(`validation/preview-stability-${kind}.json`),
        JSON.stringify(evidence, null, 2),
      );
      expect(
        Math.max(...result.spreads),
        `${state}: every sampled frame must remain stable`,
      ).toBeLessThanOrEqual(0.1);
      if (fit) {
        const [, , , , width, height, scrollWidth, scrollHeight] =
          result.samples.at(-1)!;
        expect(scrollWidth, `${state}: no horizontal scrollbar at fit`).toBe(
          width,
        );
        expect(scrollHeight, `${state}: no vertical scrollbar at fit`).toBe(
          height,
        );
        expect(width).toBeGreaterThan(0);
        expect(height).toBeGreaterThan(0);
      }
    };

    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 1536, height: 864 },
      { width: 1024, height: 768 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await page
        .getByRole("button", { name: "Fit preview", exact: true })
        .click();
      await sample("fit", true);
      await page
        .getByRole("button", { name: "Zoom in preview", exact: true })
        .click();
      await sample("zoom in");
      await page
        .getByRole("button", { name: "Fit preview", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Zoom out preview", exact: true })
        .click();
      await sample("zoom out");
    }
    if (kind === "video") {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page
        .getByRole("button", { name: "Fit preview", exact: true })
        .click();
      await page.getByRole("button", { name: "Play", exact: true }).click();
      await sample("playing", true);
      await page.getByRole("button", { name: "Pause", exact: true }).click();
      await page
        .getByRole("separator", { name: "Timeline height", exact: true })
        .focus();
      await page.keyboard.press("ArrowUp");
      await sample("timeline resized", true);
    }
    await page.screenshot({
      path: path.resolve(`validation/qa-preview-stability-${kind}.png`),
    });
  });
}
