import { test, expect } from "@playwright/test";
import path from "node:path";

test("add-track actions use quiet borderless toolbar styling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/#video");

  const addTrackButtons = page.locator(".timeline-track-actions button");
  await expect(addTrackButtons).toHaveCount(2);
  for (const button of await addTrackButtons.all()) {
    await expect(button).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
    await expect(button).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await button.hover();
    await expect(button).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
  }
});

test("video tracks stack upward, audio downward; linked drag auto-creates matching tracks and undo restores both", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#video");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/video.mp4"));
  const v = page.locator(".timeline-clip[data-kind=video]"),
    a = page.locator(".timeline-clip[data-kind=audio]");
  await page
    .getByRole("button", { name: "Add video track", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Add audio track", exact: true })
    .click();
  await expect(page.locator(".timeline-row")).toHaveCount(4);
  expect(
    await page
      .locator(".timeline-row")
      .evaluateAll((rows) =>
        rows.map((el) => [
          el.getAttribute("data-track-kind"),
          el.getAttribute("data-track-number"),
        ]),
      ),
  ).toEqual([
    ["video", "2"],
    ["video", "1"],
    ["audio", "1"],
    ["audio", "2"],
  ]);
  await v.scrollIntoViewIfNeeded();
  const b = (await v.boundingBox())!,
    dest = (await page
      .locator('.timeline-row[data-track-kind=video][data-track-number="2"]')
      .boundingBox())!;
  await page.mouse.move(b.x + 80, b.y + 20);
  await page.mouse.down();
  await page.mouse.move(b.x + 80, dest.y + 20, { steps: 5 });
  await page.mouse.up();
  await expect(v).toHaveAttribute("data-track", "2");
  await expect(a).toHaveAttribute("data-track", "2");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(v).toHaveAttribute("data-track", "1");
  await expect(a).toHaveAttribute("data-track", "1");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(v).toHaveAttribute("data-track", "2");
  await a.scrollIntoViewIfNeeded();
  const ab = (await a.boundingBox())!;
  await page.mouse.move(ab.x + 80, ab.y + 20);
  await page.mouse.down();
  await page.mouse.move(ab.x + 80, ab.y + ab.height + 35, { steps: 6 });
  await page.mouse.up();
  await expect(a).toHaveAttribute("data-track", "3");
  await expect(v).toHaveAttribute("data-track", "3");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(a).toHaveAttribute("data-track", "2");
  expect(await page.locator(".timeline-row").count()).toBe(4);
  await a.focus();
  await page.keyboard.press("ArrowDown");
  await expect(a).toHaveAttribute("data-track", "3");
  await expect(v).toHaveAttribute("data-track", "3");
  await page.getByRole("button", { name: "Unlink audio", exact: true }).click();
  await a.focus();
  await page.keyboard.press("ArrowDown");
  await expect(a).toHaveAttribute("data-track", "4");
  await expect(v).toHaveAttribute("data-track", "3");
});

for (const kind of ["video", "audio"])
  test(`${kind}: audio track mixer controls affect every clip on the track and persist on restore`, async ({
    page,
  }) => {
    await page.goto(`/#${kind}`);
    await page
      .locator("input[type=file]")
      .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
    await page
      .getByRole("button", { name: "Add audio track", exact: true })
      .click();
    await page
      .locator("input[type=file]")
      .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
    await expect(page.locator(".timeline-clip[data-kind=audio]")).toHaveCount(
      2,
    );
    await expect(
      page.locator(".timeline-clip[data-kind=audio]").nth(1),
    ).toHaveAttribute("data-track", "2");
    const gain = page.getByRole("slider", {
      name: "Volume track A1",
      exact: true,
    });
    await gain.focus();
    await page.keyboard.press("Home");
    for (let i = 0; i < 50; i++) await page.keyboard.press("ArrowRight");
    await expect(gain).toHaveValue("0.5");
    const mute = page.getByRole("button", {
      name: "Mute track A1",
      exact: true,
    });
    await mute.click();
    await expect(mute).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.locator(".timeline-clip[data-kind=audio]").first(),
    ).toHaveClass(/muted-clip/);
    await expect(
      page.locator(".timeline-clip[data-kind=audio]").nth(1),
    ).not.toHaveClass(/muted-clip/);
    await page
      .getByRole("button", { name: "Save project", exact: true })
      .click();
    await expect(page.locator(".editor-status")).toContainText(
      "saved in this browser",
    );
    await page.reload();
    await page
      .getByRole("button", { name: "Restore project", exact: true })
      .click();
    await expect(gain).toHaveValue("0.5");
    await expect(mute).toHaveAttribute("aria-pressed", "true");
  });
