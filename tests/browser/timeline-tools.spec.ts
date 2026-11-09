import { test, expect, type Page } from "@playwright/test";
import path from "node:path";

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

async function load(page: Page, kind = "video") {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/#${kind}`);
  await page
    .locator("input[type=file]")
    .setInputFiles(
      path.resolve(
        "tests/fixtures",
        kind === "audio" ? "voice.wav" : "video.mp4",
      ),
    );
  await expect(page.locator(".timeline-clip").first()).toBeVisible();
}

async function cut(page: Page, kind: string, seconds: number) {
  const ruler = (await page.locator(".timeline-ruler").boundingBox())!;
  const clip = (await page
    .locator(`.timeline-clip[data-kind=${kind}]`)
    .last()
    .boundingBox())!;
  await page.mouse.click(ruler.x + seconds * 81, clip.y + clip.height / 2);
}

async function timings(page: Page, kind: string) {
  return page
    .locator(`.timeline-clip[data-kind=${kind}]`)
    .evaluateAll((clips) =>
      clips.map((clip) => {
        const el = clip as HTMLElement;
        return [
          parseFloat(el.style.left) / 81,
          parseFloat(el.style.width) / 81,
        ];
      }),
    );
}

test("linked video/audio highlight together; split pairs and unlink keep selection scoped", async ({
  page,
}) => {
  await load(page);
  const video = page.locator(".timeline-clip[data-kind=video]");
  const audio = page.locator(".timeline-clip[data-kind=audio]");
  await expect(video).toHaveAttribute("aria-pressed", "true");
  await expect(audio).toHaveAttribute("aria-pressed", "true");
  await audio.click();
  await expect(video).toHaveAttribute("aria-pressed", "true");
  await expect(audio).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Playhead (HH:MM:SS)", { exact: true }).fill("2");
  await page.getByLabel("Playhead (HH:MM:SS)", { exact: true }).blur();
  await page
    .getByRole("button", { name: "Split at playhead", exact: true })
    .click();
  await video.last().click();
  await expect(audio.last()).toHaveAttribute("aria-pressed", "true");
  await expect(video.first()).toHaveAttribute("aria-pressed", "false");
  await expect(audio.first()).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Unlink audio", exact: true }).click();
  await expect(video.last()).toHaveAttribute("aria-pressed", "true");
  await expect(audio.last()).toHaveAttribute("aria-pressed", "false");
  await audio.last().click();
  await expect(audio.last()).toHaveAttribute("aria-pressed", "true");
  await expect(video.last()).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(video.last()).toHaveAttribute("aria-pressed", "true");
  await expect(audio.last()).toHaveAttribute("aria-pressed", "true");
});

for (const kind of ["video", "audio"]) {
  test(`${kind}: ruler and playhead drag seek both directions in Razor mode`, async ({
    page,
  }) => {
    await load(page, kind);
    await page.keyboard.press("c");
    const ruler = (await page.locator(".timeline-ruler").boundingBox())!;
    const time = page.getByLabel("Playhead (HH:MM:SS)", { exact: true });
    await page.mouse.move(ruler.x + 36, ruler.y + 20);
    await page.mouse.down();
    await page.mouse.move(ruler.x + 108, ruler.y + 20, { steps: 5 });
    await expect(time).toHaveValue("00:00:03");
    await page.mouse.move(ruler.x + 72, ruler.y + 20, { steps: 4 });
    await expect(time).toHaveValue("00:00:02");
    await page.mouse.up();
    // Grab the visible head, not just the ruler, and keep capture outside it.
    await page.mouse.move(ruler.x + 72, ruler.y + 38);
    await page.mouse.down();
    await page.mouse.move(ruler.x + 144, ruler.y + 65, { steps: 5 });
    await expect(time).toHaveValue("00:00:04");
    await page.mouse.move(ruler.x + 36, ruler.y + 65, { steps: 5 });
    await page.mouse.up();
    await expect(time).toHaveValue("00:00:01");
    expect(
      await page.locator(".timeline-scroll").evaluate((el) => el.scrollLeft),
    ).toBe(0);
    await expect(page.locator(`.timeline-clip[data-kind=${kind}]`)).toHaveCount(
      1,
    );
  });

  test(`${kind}: repeated Razor cuts stay exact after zoom/scroll and undo one at a time`, async ({
    page,
  }) => {
    await load(page, kind);
    for (let i = 0; i < 2; i++)
      await page
        .getByRole("button", { name: "Zoom in timeline", exact: true })
        .click();
    await page.locator(".timeline-scroll").evaluate((el) => {
      el.scrollLeft = 100;
    });
    await page.keyboard.press("c");
    await cut(page, kind, 2);
    await expect(page.locator(`.timeline-clip[data-kind=${kind}]`)).toHaveCount(
      2,
    );
    await cut(page, kind, 3);
    await expect(page.locator(`.timeline-clip[data-kind=${kind}]`)).toHaveCount(
      3,
    );
    const values = await timings(page, kind);
    expect(values[0][0]).toBeCloseTo(0, 5);
    expect(values[0][1]).toBeCloseTo(2, 5);
    expect(values[1]).toEqual([2, 1]);
    expect(values[2][0]).toBeCloseTo(3, 5);
    if (kind === "video") expect(await timings(page, "audio")).toEqual(values);
    await page.keyboard.press("Control+z");
    await expect(page.locator(`.timeline-clip[data-kind=${kind}]`)).toHaveCount(
      2,
    );
    await page.keyboard.press("Control+z");
    await expect(page.locator(`.timeline-clip[data-kind=${kind}]`)).toHaveCount(
      1,
    );
    await page.keyboard.press("Control+Shift+z");
    await expect(page.locator(`.timeline-clip[data-kind=${kind}]`)).toHaveCount(
      2,
    );
  });
}

test("Razor cuts on press without moving or trimming; boundary cuts leave undo intact", async ({
  page,
}) => {
  await load(page);
  await page
    .getByRole("button", { name: "Razor tool (C)", exact: true })
    .click();
  const clip = (await page
    .locator(".timeline-clip[data-kind=video]")
    .boundingBox())!;
  await page.mouse.move(clip.x + 72, clip.y + 20);
  await page.mouse.down();
  await expect(page.locator(".timeline-clip[data-kind=video]")).toHaveCount(2);
  await page.mouse.move(clip.x + 100, clip.y + 40, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator(".trim-handle")).toHaveCount(0);
  // Clicking the existing cut must not consume a history step.
  await page.mouse.click(clip.x + 72, clip.y + 20);
  await page.keyboard.press("Control+z");
  await expect(page.locator(".timeline-clip[data-kind=video]")).toHaveCount(1);
  await page.keyboard.press("Control+Shift+z");
  await expect(page.locator(".timeline-clip[data-kind=video]")).toHaveCount(2);
  await page.keyboard.press("v");
  await expect(page.locator(".trim-handle")).toHaveCount(2);
  const right = page.locator(".timeline-clip[data-kind=video]").last();
  await right.focus();
  await page.keyboard.press("ArrowRight");
  await expect(right).toHaveCSS("left", "75.6px");
});

for (const action of ["move", "trim"])
  test(`switching to Razor cancels an active ${action} without committing`, async ({
    page,
  }) => {
    await load(page);
    const target =
      action === "move"
        ? page.locator(".timeline-clip[data-kind=video]")
        : page.getByRole("button", { name: "Trim clip end", exact: true });
    const before = await page
      .getByLabel("Source out (s)", { exact: true })
      .inputValue();
    const box = (await target.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(
      box.x + box.width / 2 + (action === "trim" ? -36 : 36),
      box.y + 20,
      { steps: 3 },
    );
    await page.keyboard.press("c");
    await page.mouse.move(box.x + box.width / 2 + 72, box.y + 20, { steps: 3 });
    await page.mouse.up();
    await page.keyboard.press("v");
    await expect(page.locator(".timeline-clip[data-kind=video]")).toHaveCSS(
      "left",
      "0px",
    );
    await expect(
      page.getByLabel("Source out (s)", { exact: true }),
    ).toHaveValue(before);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(page.locator(".timeline-clip")).toHaveCount(0);
  });

test("timeline has no padding strip below its final track, empty or loaded", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#video");
  const gap = () =>
    page
      .locator(".timeline-content")
      .evaluate(
        (el) =>
          el.getBoundingClientRect().bottom -
          el
            .querySelector(".timeline-row:last-of-type")!
            .getBoundingClientRect().bottom,
      );
  await expect.poll(gap).toBeLessThanOrEqual(1);
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/video.mp4"));
  await expect(page.locator(".timeline-clip")).toHaveCount(2);
  await expect.poll(gap).toBeLessThanOrEqual(1);
});

test("short narrow layout keeps preview pixels and transport inside their panel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/#video");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/video.mp4"));
  await expect(page.locator(".editor-status")).toContainText("is ready.");
  const preview = (await page.locator(".preview-panel").boundingBox())!;
  const stage = (await page.locator(".preview-stage").boundingBox())!;
  const toolbar = (await page.locator(".preview-toolbar").boundingBox())!;
  const canvas = (await page.locator(".preview-stage canvas").boundingBox())!;
  expect(stage.height).toBeGreaterThanOrEqual(44);
  expect(canvas.height).toBeGreaterThan(24);
  expect(toolbar.y + toolbar.height).toBeLessThanOrEqual(
    preview.y + preview.height,
  );
  const timeline = (await page.locator(".timeline").boundingBox())!;
  expect(timeline.y + timeline.height).toBeLessThanOrEqual(720);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(1);
});

test.describe("classic timeline scrollbar", () => {
  test("native bottom thumb scrolls right and left without seeking", async ({
    page,
  }) => {
    await load(page);
    for (let i = 0; i < 2; i++)
      await page
        .getByRole("button", { name: "Zoom in timeline", exact: true })
        .click();
    const scroll = page.locator(".timeline-scroll");
    const g = await scroll.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return {
        x: r.x,
        y: r.y,
        width: el.clientWidth,
        height: el.clientHeight,
        outerHeight: el.getBoundingClientRect().height,
        total: el.scrollWidth,
      };
    });
    expect(g.outerHeight - g.height).toBeGreaterThan(0);
    expect(g.total).toBeGreaterThan(g.width);
    const x = g.x + (g.width * g.width) / g.total / 2;
    const y = g.y + g.height + (g.outerHeight - g.height) / 2;
    expect(y).toBeLessThan(800);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 120, y, { steps: 8 });
    await page.mouse.up();
    await expect
      .poll(() => scroll.evaluate((el) => el.scrollLeft))
      .toBeGreaterThan(100);
    const after = await scroll.evaluate((el) => el.scrollLeft);
    await page.mouse.move(x + 120, y);
    await page.mouse.down();
    await page.mouse.move(x + 30, y, { steps: 8 });
    await page.mouse.up();
    await expect
      .poll(() => scroll.evaluate((el) => el.scrollLeft))
      .toBeLessThan(after);
    await expect(
      page.getByLabel("Playhead (HH:MM:SS)", { exact: true }),
    ).toHaveValue("00:00:00");
  });
});

test("tool keyboard controls ignore text entry and modifiers; Enter cuts at playhead", async ({
  page,
}) => {
  await load(page, "audio");
  const selection = page.getByRole("button", {
    name: "Selection tool (V)",
    exact: true,
  });
  const razor = page.getByRole("button", {
    name: "Razor tool (C)",
    exact: true,
  });
  const input = page.getByLabel("Playhead (HH:MM:SS)", { exact: true });
  await input.focus();
  await page.keyboard.press("c");
  await expect(selection).toHaveAttribute("aria-pressed", "true");
  await input.fill("2");
  await input.blur();
  await selection.focus();
  await page.keyboard.press("Control+c");
  await expect(selection).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowRight");
  await expect(razor).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(razor).toHaveAttribute("aria-pressed", "true");
  await page.locator(".timeline-clip").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".timeline-clip")).toHaveCount(2);
  const head = page.getByRole("slider", {
    name: "Timeline playhead",
    exact: true,
  });
  await head.focus();
  await page.keyboard.press("ArrowRight");
  await expect(input).toHaveValue("00:00:02.100");
  await page.keyboard.press("Home");
  await expect(input).toHaveValue("00:00:00");
  await page.keyboard.press("v");
  await expect(selection).toHaveAttribute("aria-pressed", "true");
});

test("timeline tools stay grouped with zoom on narrow layouts in both themes", async ({
  page,
}) => {
  await load(page);
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (theme) =>
        document.documentElement.classList.toggle("dark", theme === "dark"),
      theme,
    );
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const g = await page.locator(".timeline .panel-head").evaluate((el) => {
        const tools = el
          .querySelector('[aria-label="Timeline tools"]')!
          .getBoundingClientRect();
        const zoom = el
          .querySelector('[aria-label="Zoom timeline"]')!
          .getBoundingClientRect();
        return {
          tools: { y: tools.y, right: tools.right },
          zoom: { y: zoom.y, right: zoom.right },
          buttons: [...el.querySelectorAll("button")].map((b) => {
            const r = b.getBoundingClientRect();
            return [r.width, r.height];
          }),
          overflow: document.documentElement.scrollWidth > innerWidth,
        };
      });
      expect(g.overflow).toBe(false);
      expect(g.tools.right).toBeLessThanOrEqual(width);
      expect(g.zoom.right).toBeLessThanOrEqual(width);
      expect(Math.abs(g.tools.y - g.zoom.y)).toBeLessThanOrEqual(1);
      for (const [w, h] of g.buttons) {
        expect(w).toBeGreaterThanOrEqual(44);
        expect(h).toBeGreaterThanOrEqual(44);
      }
      await page.screenshot({
        path: path.resolve(`validation/timeline-tools-${theme}-${width}.png`),
        fullPage: true,
      });
    }
  }
});

test("native touch can scrub, pan and cut audio with on-screen tools", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    await page.goto("http://127.0.0.1:4174/#audio");
    await page
      .locator("input[type=file]")
      .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
    await expect(page.locator(".timeline-clip")).toBeVisible();
    await page
      .getByRole("button", { name: "Razor tool (C)", exact: true })
      .tap();
    await expect(
      page.getByRole("button", { name: "Razor tool (C)", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    const clip = (await page.locator(".timeline-clip").boundingBox())!;
    await page.touchscreen.tap(clip.x + 72, clip.y + 20);
    await expect(page.locator(".timeline-clip")).toHaveCount(2);
    await page
      .getByRole("button", { name: "Selection tool (V)", exact: true })
      .tap();
    await expect(
      page.getByRole("button", { name: "Selection tool (V)", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await page
      .getByRole("button", { name: "Add audio track", exact: true })
      .tap();
    await expect(page.locator(".timeline-row")).toHaveCount(2);
    const ruler = (await page.locator(".timeline-ruler").boundingBox())!;
    const cdp = await context.newCDPSession(page);
    const touch = async (
      type: "touchStart" | "touchMove" | "touchEnd",
      x = 0,
      y = 0,
    ) => {
      await cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }],
      });
      // Sample the gesture over rendered frames, like a physical swipe.
      await page.evaluate(() => new Promise(requestAnimationFrame));
    };
    await touch("touchStart", ruler.x + 36, ruler.y + 20);
    await touch("touchMove", ruler.x + 108, ruler.y + 20);
    await touch("touchEnd");
    await expect(
      page.getByLabel("Playhead (HH:MM:SS)", { exact: true }),
    ).toHaveValue("00:00:03");
    // Use the center of a genuinely empty track. Chrome's touch adjustment
    // can retarget the thin gap below a clip to that clip, starting a move.
    const lane = (await page.locator(".timeline-row").last().boundingBox())!;
    const swipeY = lane.y + lane.height / 2;
    await touch("touchStart", 340, swipeY);
    for (let i = 1; i <= 6; i++) await touch("touchMove", 340 - i * 25, swipeY);
    await touch("touchEnd");
    await expect
      .poll(() =>
        page.locator(".timeline-scroll").evaluate((el) => el.scrollLeft),
      )
      .toBeGreaterThan(0);
  } finally {
    await context.close();
  }
});
