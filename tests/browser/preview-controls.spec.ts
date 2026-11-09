import { test, expect } from "@playwright/test";
import path from "node:path";
import { rolldown } from "rolldown";
import { execFileSync } from "node:child_process";

for (const kind of ["image", "video"]) {
  test(`${kind}: rotate handle stays centered above media at fit and zoom`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 900, height: 700 });
    await page.goto(`/#${kind}`);
    await page
      .locator("input[type=file]")
      .setInputFiles(
        path.resolve(
          "tests/fixtures",
          kind === "image" ? "image.png" : "video.mp4",
        ),
      );

    const alignment = async () =>
      page.locator(".rotate-handle").evaluate((button) => {
        const frame = button.parentElement!.getBoundingClientRect();
        const handle = button.getBoundingClientRect();
        return {
          frameCenter: frame.left + frame.width / 2,
          handleCenter: handle.left + handle.width / 2,
        };
      });
    await expect
      .poll(async () => (await alignment()).handleCenter)
      .toBeCloseTo((await alignment()).frameCenter, 0);

    await page
      .getByRole("button", { name: "Zoom out preview", exact: true })
      .click();
    await expect
      .poll(async () => {
        const { frameCenter, handleCenter } = await alignment();
        return Math.abs(handleCenter - frameCenter);
      })
      .toBeLessThanOrEqual(0.5);
  });

  test(`${kind}: Shift resize keeps center, ratio and a single undo transaction`, async ({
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
    const magnet = page.getByRole("button", { name: "Magnet", exact: true });
    if ((await magnet.getAttribute("aria-pressed")) === "true")
      await magnet.click();
    for (const [label, value] of [
      ["Width (px)", "200"],
      ["Height (px)", "100"],
      ["Position X (px)", "40"],
      ["Position Y (px)", "30"],
      ["Rotation (°)", "13.7"],
    ]) {
      await page.getByLabel(label, { exact: true }).fill(value);
      await page.getByLabel(label, { exact: true }).blur();
    }
    await page.locator(".preview-stage").scrollIntoViewIfNeeded();
    const handle = page.getByRole("button", {
        name: "Resize media bottom right",
        exact: true,
      }),
      b = (await handle.boundingBox())!,
      f = (await page.locator(".canvas-frame").boundingBox())!,
      a = (13.7 * Math.PI) / 180;
    await page.keyboard.down("Shift");
    await page.mouse.move(b.x + 22, b.y + 22);
    await page.mouse.down();
    await page.mouse.move(
      b.x + 22 + (20 * Math.cos(a) * f.width) / 320,
      b.y + 22 + (20 * Math.sin(a) * f.height) / 180,
      { steps: 5 },
    );
    await page.mouse.up();
    await page.keyboard.up("Shift");
    await expect
      .poll(async () =>
        Number(
          await page.getByLabel("Width (px)", { exact: true }).inputValue(),
        ),
      )
      .toBeCloseTo(240, 3);
    expect(
      Number(
        await page.getByLabel("Position X (px)", { exact: true }).inputValue(),
      ),
    ).toBeCloseTo(20, 3);
    expect(
      Number(
        await page.getByLabel("Position Y (px)", { exact: true }).inputValue(),
      ),
    ).toBeCloseTo(20, 3);
    await page.keyboard.press("Control+z");
    await expect(page.getByLabel("Width (px)", { exact: true })).toHaveValue(
      "200",
    );
    await expect(
      page.getByLabel("Position X (px)", { exact: true }),
    ).toHaveValue("40");
  });
  test(`${kind}: preview zoom exposes rotated handles without editing output`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/#${kind}`);
    await page
      .locator("input[type=file]")
      .setInputFiles(
        path.resolve(
          "tests/fixtures",
          kind === "image" ? "image.png" : "video.mp4",
        ),
      );
    await page.getByLabel("Rotation (°)", { exact: true }).fill("30");
    await page.getByLabel("Rotation (°)", { exact: true }).blur();
    const before = (await page.locator(".canvas-frame").boundingBox())!.width;
    await page
      .getByRole("button", { name: "Zoom out preview", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Zoom out preview", exact: true })
      .click();
    await expect
      .poll(
        async () => (await page.locator(".canvas-frame").boundingBox())!.width,
      )
      .toBeLessThan(before * 0.7);
    const stage = (await page.locator(".preview-stage").boundingBox())!;
    for (const h of await page.locator(".resize-handle,.rotate-handle").all()) {
      const b = (await h.boundingBox())!;
      expect(b.x + b.width / 2).toBeGreaterThan(stage.x);
      expect(b.y + b.height / 2).toBeGreaterThan(stage.y);
      expect(b.x + b.width / 2).toBeLessThan(stage.x + stage.width);
      expect(b.y + b.height / 2).toBeLessThan(stage.y + stage.height);
    }
    await expect(page.getByLabel("Width (px)", { exact: true })).toHaveValue(
      "320",
    );
    await page
      .getByRole("button", { name: "Fit preview", exact: true })
      .click();
    await expect(
      page.getByLabel("Preview zoom (%)", { exact: true }),
    ).toHaveValue("100");
    await expect
      .poll(
        async () => (await page.locator(".canvas-frame").boundingBox())!.width,
      )
      .toBeCloseTo(before, 1);
    await page
      .getByRole("button", { name: "Zoom in preview", exact: true })
      .click();
    expect(
      (await page.locator(".canvas-frame").boundingBox())!.width,
    ).toBeGreaterThan(before);
  });
  test(`${kind}: Shift resize and preview zoom export actual centered pixels`, async ({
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
    const toggle = page.getByRole("button", { name: "Magnet", exact: true });
    if ((await toggle.getAttribute("aria-pressed")) === "true")
      await toggle.click();
    for (const [label, value] of [
      ["Width (px)", "200"],
      ["Height (px)", "100"],
      ["Position X (px)", "60"],
      ["Position Y (px)", "40"],
    ]) {
      await page.getByLabel(label, { exact: true }).fill(value);
      await page.getByLabel(label, { exact: true }).blur();
    }
    await page
      .getByRole("button", { name: "Zoom out preview", exact: true })
      .click();
    const handle = page.getByRole("button", {
        name: "Resize media bottom right",
        exact: true,
      }),
      b = (await handle.boundingBox())!,
      f = (await page.locator(".canvas-frame").boundingBox())!;
    await page.keyboard.down("Shift");
    await page.mouse.move(b.x + 22, b.y + 22);
    await page.mouse.down();
    await page.mouse.move(
      b.x + 22 + (20 * f.width) / 320,
      b.y + 22 + (10 * f.height) / 180,
      { steps: 5 },
    );
    await page.mouse.up();
    await page.keyboard.up("Shift");
    await expect
      .poll(async () =>
        Number(
          await page.getByLabel("Width (px)", { exact: true }).inputValue(),
        ),
      )
      .toBeCloseTo(240, 3);
    const pending = page.waitForEvent("download");
    await page
      .getByRole("button", {
        name: kind === "image" ? "Export file" : "Save frame at 0.000s",
        exact: true,
      })
      .click();
    const file = await (await pending).path();
    const actual = JSON.parse(
      execFileSync(
        "python3",
        [
          "-c",
          "from PIL import Image;import json,sys;im=Image.open(sys.argv[1]).convert('RGBA');print(json.dumps({'size':im.size,'bounds':im.getchannel('A').getbbox()}))",
          file!,
        ],
        { encoding: "utf8" },
      ),
    );
    expect(actual).toEqual({ size: [320, 180], bounds: [40, 30, 280, 150] });
  });
  test(`${kind}: returning to a paused preview redraws an invalidated backing store`, async ({
    page,
    context,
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
    const canvas = page.locator(".canvas-frame canvas");
    const pixels = () =>
      canvas.evaluate((c) => {
        const cv = c as HTMLCanvasElement;
        return cv.getContext("2d")!.getImageData(50, 50, 1, 1).data[3];
      });
    await expect.poll(pixels).toBe(255);
    const other = await context.newPage();
    await other.goto("about:blank");
    await other.bringToFront();
    // Model the browser discarding the paused canvas bitmap, not the source asset.
    await canvas.evaluate((c) => {
      const cv = c as HTMLCanvasElement;
      cv.width = cv.width;
    });
    expect(await pixels()).toBe(0);
    await page.bringToFront();
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect.poll(pixels).toBe(255);
    await canvas.evaluate((c) => {
      const cv = c as HTMLCanvasElement;
      cv.width = cv.width;
      cv.dispatchEvent(new Event("contextrestored"));
    });
    await expect.poll(pixels).toBe(255);
    await expect(page.getByLabel("Width (px)", { exact: true })).toHaveValue(
      "320",
    );
    await other.close();
  });
  test(`${kind}: tilted edge snaps only with Magnet, releases, and honors Alt at preview zoom`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/#${kind}`);
    await page
      .locator("input[type=file]")
      .setInputFiles(
        path.resolve(
          "tests/fixtures",
          kind === "image" ? "image.png" : "video.mp4",
        ),
      );
    await expect(page.locator(".asset-row")).toHaveCount(1);
    await page
      .getByRole("button", { name: "Zoom out preview", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Zoom out preview", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Zoom out preview", exact: true })
      .click();
    for (const [enabled, alt] of [
      [true, false],
      [false, false],
      [true, true],
    ]) {
      const toggle = page.getByRole("button", { name: "Magnet", exact: true });
      if ((await toggle.getAttribute("aria-pressed")) !== String(enabled))
        await toggle.click();
      // At 30°, covering a 320×180 frame requires h=160+90√3, w=2h.
      const h = 160 + 90 * Math.sqrt(3);
      for (const [label, value] of [
        ["Width (px)", String(2 * (h - 3))],
        ["Height (px)", String(h - 3)],
        ["Position X (px)", String(160 - (h - 3))],
        ["Position Y (px)", String(90 - (h - 3) / 2)],
        ["Rotation (°)", "30"],
      ]) {
        await page.getByLabel(label, { exact: true }).fill(value);
        await page.getByLabel(label, { exact: true }).blur();
      }
      await page.locator(".preview-stage").evaluate((el) => {
        el.scrollTop = 0;
        el.scrollLeft = 0;
      });
      const handle = page.getByRole("button", {
          name: "Resize media bottom right",
          exact: true,
        }),
        b = (await handle.boundingBox())!,
        f = (await page.locator(".canvas-frame").boundingBox())!;
      await page.keyboard.down("Shift");
      if (alt) await page.keyboard.down("Alt");
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(
        b.x + b.width / 2 + (Math.cos(Math.PI / 6) * f.width) / 320,
        b.y + b.height / 2 + (Math.sin(Math.PI / 6) * f.height) / 180,
        { steps: 3 },
      );
      if (enabled && !alt) {
        await expect(page.locator(".frame-contacts")).toBeVisible();
        await expect(page.locator(".preview-coverage")).toHaveText(
          "Frame covered by media",
        );
        await page.screenshot({
          path: path.resolve(`validation/qa-tilted-contact-${kind}.png`),
        });
        await page.mouse.move(
          b.x + b.width / 2 + (25 * Math.cos(Math.PI / 6) * f.width) / 320,
          b.y + b.height / 2 + (25 * Math.sin(Math.PI / 6) * f.height) / 180,
          { steps: 3 },
        );
        await expect(page.locator(".frame-contacts")).toHaveCount(0);
      } else {
        await expect(page.locator(".frame-contacts")).toHaveCount(0);
        await expect(page.locator(".preview-coverage")).toHaveText(
          "Frame is not covered by media",
        );
      }
      await handle.dispatchEvent("pointercancel", { pointerId: 1 });
      await page.mouse.up();
      await page.keyboard.up("Shift");
      if (alt) await page.keyboard.up("Alt");
    }
  });
}

for (const kind of ["video", "audio"])
  test(`${kind}: resize timeline with minimum, cancellation and keyboard; track headers scroll away`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/#${kind}`);
    await page
      .locator("input[type=file]")
      .setInputFiles(
        path.resolve(
          "tests/fixtures",
          kind === "video" ? "video.mp4" : "voice.wav",
        ),
      );
    await expect(page.locator(".timeline-clip")).toHaveCount(
      kind === "video" ? 2 : 1,
    );
    const viewport = page.locator(".timeline-scroll"),
      separator = page.getByRole("separator", {
        name: "Timeline height",
        exact: true,
      });
    const b = (await separator.boundingBox())!,
      before = (await viewport.boundingBox())!.height;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 - 100, {
      steps: 5,
    });
    await page.mouse.up();
    await expect
      .poll(async () => (await viewport.boundingBox())!.height)
      .toBeGreaterThan(before + 60);
    await separator.focus();
    await page.keyboard.press("End");
    expect(
      (await page.locator(".preview-panel").boundingBox())!.height,
    ).toBeGreaterThanOrEqual(180);
    const maxTimeline = (await page.locator(".timeline").boundingBox())!;
    expect(maxTimeline.y + maxTimeline.height).toBeLessThanOrEqual(900);
    await separator.focus();
    await page.keyboard.press("Home");
    await expect
      .poll(async () => (await viewport.boundingBox())!.height)
      .toBe(128);
    await page.keyboard.press("ArrowUp");
    await expect
      .poll(async () => (await viewport.boundingBox())!.height)
      .toBe(148);
    const r = (await separator.boundingBox())!;
    await separator.dispatchEvent("pointerdown", {
      button: 0,
      pointerId: 17,
      clientY: r.y,
    });
    await separator.dispatchEvent("pointermove", {
      pointerId: 17,
      clientY: r.y - 80,
    });
    await separator.dispatchEvent("pointercancel", { pointerId: 17 });
    await expect
      .poll(async () => (await viewport.boundingBox())!.height)
      .toBe(148);
    await page
      .getByRole("button", { name: "Zoom in timeline", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Zoom in timeline", exact: true })
      .click();
    const header = page.locator(".track-label").first(),
      heading = page.locator(".timeline-track-heading"),
      x = (await header.boundingBox())!.x,
      hx = (await heading.boundingBox())!.x;
    await viewport.evaluate((el) => {
      el.scrollLeft = 200;
    });
    await expect
      .poll(async () => (await header.boundingBox())!.x)
      .toBeCloseTo(x - 200, 1);
    expect((await heading.boundingBox())!.x).toBeCloseTo(hx - 200, 1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: path.resolve(`validation/qa-timeline-resized-${kind}.png`),
    });
  });

test("stale async paints never replace the latest preview pixels", async ({
  page,
}) => {
  const bundle = await rolldown({
    input: "preview-harness",
    plugins: [
      {
        name: "test-harness",
        resolveId(id) {
          if (id === "preview-harness") return "\0preview-harness";
        },
        load(id) {
          if (id === "\0preview-harness")
            return `export {paint} from ${JSON.stringify(path.resolve("src/media/preview.ts"))};export {createProject,makeClip} from ${JSON.stringify(path.resolve("src/core/project.ts"))};`;
        },
      },
    ],
  });
  const { output } = await bundle.generate({ format: "es" });
  await bundle.close();
  await page.route("**/validation/preview-paint-harness.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: output[0].code }),
  );
  await page.goto("/#image");
  // An in-page harness bundled from production code lets two real frame decodes
  // complete out of order without introducing any production test hooks.
  const result = await page.evaluate(async () => {
    const url = "/validation/preview-paint-harness.js";
    const { paint, createProject, makeClip } = await import(url);
    const source = (color: string) => {
      const c = document.createElement("canvas");
      c.width = c.height = 2;
      c.getContext("2d")!.fillStyle = color;
      c.getContext("2d")!.fillRect(0, 0, 2, 2);
      return c;
    };
    let resolve!: (frame: { canvas: HTMLCanvasElement }) => void;
    const slow = new Promise<{ canvas: HTMLCanvasElement }>(
      (r) => (resolve = r),
    );
    const dest = document.createElement("canvas"),
      clip = { ...makeClip("s", "video", 1, 2, 2), id: "c" },
      p = { ...createProject("video"), width: 2, height: 2, clips: [clip] };
    const assets = new Map([
      [
        "s",
        {
          asset: { width: 2, height: 2 },
          preview: {
            getCanvas: (time: number) =>
              time === 0 ? slow : Promise.resolve({ canvas: source("blue") }),
          },
        },
      ],
    ]);
    const first = paint(dest, p, assets, 0);
    await paint(dest, p, assets, 0.5);
    resolve({ canvas: source("red") });
    await first;
    return [...dest.getContext("2d")!.getImageData(0, 0, 1, 1).data];
  });
  expect(result).toEqual([0, 0, 255, 255]);
});
