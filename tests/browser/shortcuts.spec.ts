import { test, expect } from "@playwright/test";
import path from "node:path";
for (const kind of ["image", "video"])
  test(`${kind}: Shift resize keeps aspect ratio with magnet on or off without changing persistent lock`, async ({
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
    for (const magnet of [false, true]) {
      const toggle = page.getByRole("button", { name: "Magnet", exact: true });
      if ((await toggle.getAttribute("aria-pressed")) !== String(magnet))
        await toggle.click();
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
      const handle = page.getByRole("button", {
        name: "Resize media bottom right",
        exact: true,
      });
      await handle.scrollIntoViewIfNeeded();
      const b = (await handle.boundingBox())!,
        f = (await page.locator(".canvas-frame").boundingBox())!;
      const angle = (13.7 * Math.PI) / 180;
      await page.keyboard.down("Shift");
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(
        b.x +
          b.width / 2 +
          ((30 * Math.cos(angle) - 3 * Math.sin(angle)) * f.width) / 320,
        b.y +
          b.height / 2 +
          ((30 * Math.sin(angle) + 3 * Math.cos(angle)) * f.height) / 180,
        { steps: 4 },
      );
      await page.mouse.up();
      await page.keyboard.up("Shift");
      await expect
        .poll(async () =>
          Number(
            await page.getByLabel("Width (px)", { exact: true }).inputValue(),
          ),
        )
        .toBeGreaterThan(210);
      const width = Number(
          await page.getByLabel("Width (px)", { exact: true }).inputValue(),
        ),
        height = Number(
          await page.getByLabel("Height (px)", { exact: true }).inputValue(),
        );
      expect(width / height).toBeCloseTo(2, 5);
      await expect(
        page.getByRole("switch", { name: "Lock aspect ratio", exact: true }),
      ).toHaveAttribute("aria-checked", "false");
      await page.keyboard.press("Control+z");
      await expect(page.getByLabel("Width (px)", { exact: true })).toHaveValue(
        "200",
      );
    }
  });
test("editor shortcuts split linked tracks, delete, undo/redo, save, mute and ignore typing or open dialogs", async ({
  page,
}) => {
  await page.goto("/#video");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/video.mp4"));
  await page.getByLabel("Playhead (HH:MM:SS)", { exact: true }).fill("2");
  await page.getByLabel("Playhead (HH:MM:SS)", { exact: true }).blur();
  await page.locator(".timeline-clip").first().focus();
  await page.keyboard.press("Control+b");
  await expect(page.locator(".timeline-clip")).toHaveCount(4);
  await page.keyboard.press("Delete");
  await expect(page.locator(".timeline-clip")).toHaveCount(2);
  await page.keyboard.press("Control+z");
  await expect(page.locator(".timeline-clip")).toHaveCount(4);
  await page.keyboard.press("Control+Shift+z");
  await expect(page.locator(".timeline-clip")).toHaveCount(2);
  await page.keyboard.press("Control+y");
  await expect(page.locator(".timeline-clip")).toHaveCount(2);
  await page.locator(".timeline-clip[data-kind=audio]").first().click();
  await page.locator(".timeline-clip[data-kind=audio]").first().focus();
  await page.keyboard.press("m");
  await expect(
    page.getByRole("switch", { name: "Mute clip", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Control+s");
  await expect(page.locator(".editor-status")).toContainText(
    "saved in this browser",
  );
  const input = page.getByLabel("Timeline start (s)", { exact: true });
  await input.focus();
  await page.keyboard.press("Delete");
  await expect(page.locator(".timeline-clip")).toHaveCount(2);
  await input.press("Escape");
  await input.blur();
  await page.locator(".timeline-clip").first().focus();
  await page.keyboard.press("l");
  await expect(
    page.getByLabel("Playhead (HH:MM:SS)", { exact: true }),
  ).toHaveValue("00:00:03");
  await page.keyboard.press("j");
  await expect(
    page.getByLabel("Playhead (HH:MM:SS)", { exact: true }),
  ).toHaveValue("00:00:02");
  await page.keyboard.press("Space");
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("k");
  await expect(
    page.getByRole("button", { name: "Play", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", {
      name: "Editor keyboard shortcuts",
      exact: true,
    }),
  ).toContainText("Shift");
});
test("empty timeline keeps blank tracks without messages or scrolling on narrow screens", async ({
  page,
}) => {
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/#video");
    const timeline = page.getByRole("region", {
      name: "Video and audio timeline",
      exact: true,
    });
    await expect(timeline).toBeVisible();
    await expect(
      timeline.getByText("Timeline is empty", { exact: true }),
    ).toHaveCount(0);
    await expect(
      timeline.getByText("Import video or audio to start arranging clips.", {
        exact: true,
      }),
    ).toHaveCount(0);
    await expect(
      timeline.getByRole("button", { name: "Zoom in timeline", exact: true }),
    ).toBeDisabled();
    const geometry = await timeline.evaluate((el) => {
      const content = el.querySelector(".timeline-content")!,
        scroll = el.querySelector(".timeline-scroll")!,
        ruler = el.querySelector(".timeline-ruler")!;
      const viewport = scroll;
      return {
        content: content.getBoundingClientRect().width,
        scroll: scroll.getBoundingClientRect().width,
        font: parseFloat(
          getComputedStyle(ruler.querySelector("span")!).fontSize,
        ),
        scrollHeight: viewport.scrollHeight,
        clientHeight: viewport.clientHeight,
        scrollWidth: viewport.scrollWidth,
        clientWidth: viewport.clientWidth,
        trackRows: el.querySelectorAll(".timeline-row").length,
      };
    });
    expect(geometry.content).toBeGreaterThanOrEqual(geometry.scroll - 1);
    expect(geometry.font).toBeGreaterThanOrEqual(12);
    expect(geometry.trackRows).toBe(2);
    expect(geometry.scrollHeight).toBeLessThanOrEqual(geometry.clientHeight);
    expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.clientWidth);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test("approved spring motion is present for controls and absent with reduced motion", async ({
  page,
}) => {
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/");
  await expect(page.getByRole("tab", { name: "All tools" })).toBeVisible();
  const styles = async () =>
    page.evaluate(() => {
      const transition = (element: Element, prop: string) =>
        getComputedStyle(element).getPropertyValue(prop);
      const button = document.querySelector(".btn");
      const card = document.querySelector(".tool-card");
      const tab = document.querySelector(".tabs button");
      if (!button || !card || !tab) throw new Error("Missing catalog controls");
      return {
        button: transition(button, "transition-duration"),
        card: transition(card, "transition-duration"),
        tab: transition(tab, "transition-duration"),
      };
    });
  const normal = await styles();
  for (const control of ["button", "card"])
    expect(
      parseFloat(normal[control as keyof typeof normal]),
      `${control} normal motion`,
    ).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Open tool search" }).click();
  const normalDialogDuration = await page
    .locator(".command-dialog")
    .evaluate((el) => getComputedStyle(el).animationDuration);
  expect(parseFloat(normalDialogDuration)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");

  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/image.png"));
  await expect(
    page.getByRole("switch", { name: "Lock aspect ratio" }),
  ).toBeVisible();
  const editorStyles = async () =>
    page.evaluate(() => {
      const segmented = document.querySelector(".segmented button");
      const thumb = document.querySelector(".switch > span");
      if (!segmented || !thumb) throw new Error("Missing editor controls");
      return {
        segmented: getComputedStyle(segmented).transitionDuration,
        switchThumb: getComputedStyle(thumb).transitionDuration,
      };
    });
  const normalEditor = await editorStyles();
  for (const [control, duration] of Object.entries(normalEditor))
    expect(parseFloat(duration), `${control} normal motion`).toBeGreaterThan(0);
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Export" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.getByRole("radio", { name: "Edit", exact: true }).click();
  await page.getByRole("switch", { name: "Lock aspect ratio" }).click();
  await expect(
    page.getByRole("switch", { name: "Lock aspect ratio" }),
  ).toHaveAttribute("aria-checked", "true");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("tab", { name: "All tools" })).toBeVisible();
  const reduced = await styles();
  for (const control of ["button", "card"])
    expect(
      parseFloat(reduced[control as keyof typeof reduced]),
      `${control} reduced motion`,
    ).toBe(0);
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/image.png"));
  await expect(
    page.getByRole("switch", { name: "Lock aspect ratio" }),
  ).toBeVisible();
  const reducedEditor = await editorStyles();
  for (const [control, duration] of Object.entries(reducedEditor))
    expect(parseFloat(duration), `${control} reduced motion`).toBe(0);
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Export" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Open tool search" }).click();
  const dialogDuration = await page
    .locator(".command-dialog")
    .evaluate((el) => getComputedStyle(el).animationDuration);
  expect(parseFloat(dialogDuration)).toBe(0);
});

test("empty timeline has no scrollbars in a short editor viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 160 });
  await page.goto("/#audio");
  const timeline = page.getByRole("region", {
    name: "Video and audio timeline",
    exact: true,
  });
  await expect(timeline).toBeVisible();
  const scroll = timeline.locator(".timeline-scroll");
  await expect
    .poll(() => scroll.evaluate((el) => el.clientHeight))
    .toBeGreaterThan(0);
  const dimensions = await scroll.evaluate((el) => ({
    clientWidth: el.clientWidth,
    clientHeight: el.clientHeight,
    scrollWidth: el.scrollWidth,
    scrollHeight: el.scrollHeight,
  }));
  expect(dimensions.scrollWidth).toBe(dimensions.clientWidth);
  expect(dimensions.scrollHeight).toBe(dimensions.clientHeight);
});

for (const kind of ["video", "audio"])
  test(`${kind}: Premiere-style Razor and Selection shortcuts`, async ({
    page,
  }) => {
    await page.goto(`/#${kind}`);
    await page
      .locator("input[type=file]")
      .setInputFiles(
        path.resolve(
          "tests/fixtures",
          kind === "video" ? "video.mp4" : "voice.wav",
        ),
      );
    const clip = page.locator(`.timeline-clip[data-kind=${kind}]`).first();
    await expect(clip).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Razor tool (C)", exact: true }),
    ).toBeEnabled();
    await clip.focus();
    await page.keyboard.press("c");
    await expect(
      page.getByRole("button", { name: "Razor tool (C)", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    const box = (await clip.boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.6, box.y + box.height / 2);
    await expect(page.locator(`.timeline-clip[data-kind=${kind}]`)).toHaveCount(
      2,
    );
    await page.keyboard.press("v");
    await expect(
      page.getByRole("button", { name: "Selection tool (V)", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  });

test("Shift-drag on the timeline ruler pans without moving the playhead", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await page.goto("/#video");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/video.mp4"));
  await page
    .getByRole("button", { name: "Zoom in timeline", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Zoom in timeline", exact: true })
    .click();
  const viewport = page.locator(".timeline-scroll"),
    ruler = page.locator(".timeline-ruler");
  await expect
    .poll(() => viewport.evaluate((el) => el.scrollWidth - el.clientWidth))
    .toBeGreaterThan(0);
  const before = await page
    .getByLabel("Playhead (HH:MM:SS)", { exact: true })
    .inputValue();
  const box = (await ruler.boundingBox())!;
  const startX = Math.min(box.x + box.width * 0.7, 900);
  const endX = Math.max(box.x + 24, startX - 400);
  await page.keyboard.down("Shift");
  await page.mouse.move(startX, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(endX, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect
    .poll(() => viewport.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(0);
  await expect(
    page.getByLabel("Playhead (HH:MM:SS)", { exact: true }),
  ).toHaveValue(before);
});
