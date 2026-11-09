import { test, expect } from "@playwright/test";
import path from "node:path";

for (const kind of ["image", "video", "audio"]) {
  test(`${kind}: manual preview zoom percentage updates the local preview only`, async ({
    page,
  }) => {
    await page.goto(`/#${kind}`);
    await page
      .locator("input[type=file]")
      .setInputFiles(
        path.resolve(
          "tests/fixtures",
          kind === "image"
            ? "image.png"
            : kind === "video"
              ? "video.mp4"
              : "voice.wav",
        ),
      );

    const zoom = page.getByLabel("Preview zoom (%)", { exact: true });
    await expect(zoom).toBeVisible({ timeout: 5000 });
    const visualSelector =
      kind === "audio" ? ".audio-preview" : ".canvas-frame";
    await zoom.fill("150");
    await zoom.blur();
    await expect(zoom).toHaveValue("150");
    const widthAt150 = await page
      .locator(visualSelector)
      .evaluate((el) => el.getBoundingClientRect().width);
    await page
      .getByRole("button", { name: "Zoom in preview", exact: true })
      .click();
    await expect(zoom).toHaveValue("225");
    await expect
      .poll(async () =>
        page
          .locator(visualSelector)
          .evaluate((el) => el.getBoundingClientRect().width),
      )
      .toBeCloseTo(widthAt150 * 1.5, 0);
    await page
      .getByRole("button", { name: "Zoom out preview", exact: true })
      .click();
    await expect(zoom).toHaveValue("150");

    const previewWidth = await page.evaluate((mediaKind) => {
      const stage = document.querySelector<HTMLElement>(".preview-stage")!;
      const visual = document.querySelector<HTMLElement>(
        mediaKind === "audio" ? ".audio-preview" : ".canvas-frame",
      )!;
      return {
        visual: visual.getBoundingClientRect().width,
        stage: stage.clientWidth,
        scroll: stage.scrollWidth,
      };
    }, kind);
    expect(previewWidth.visual).toBeGreaterThan(100);
    if (kind === "image" || kind === "audio")
      expect(previewWidth.scroll).toBeGreaterThan(previewWidth.stage);

    if (kind !== "audio") {
      await expect(page.getByLabel("Width (px)", { exact: true })).toHaveValue(
        "320",
      );
      await expect(page.getByLabel("Height (px)", { exact: true })).toHaveValue(
        "180",
      );
    }

    await zoom.fill("5");
    await zoom.blur();
    await expect(zoom).toHaveValue("10");
    await zoom.fill("900");
    await zoom.blur();
    await expect(zoom).toHaveValue("400");

    await page
      .getByRole("button", { name: "Fit preview", exact: true })
      .click();
    await expect(zoom).toHaveValue("100");
    const fitOverflow = await page
      .locator(".preview-stage")
      .evaluate((stage) => ({
        width: stage.clientWidth,
        height: stage.clientHeight,
        scrollWidth: stage.scrollWidth,
        scrollHeight: stage.scrollHeight,
      }));
    expect(fitOverflow.scrollWidth).toBe(fitOverflow.width);
    expect(fitOverflow.scrollHeight).toBe(fitOverflow.height);
  });
}

test("preview zoom restores an empty draft and Escape cancels it", async ({
  page,
}) => {
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/image.png"));

  const zoom = page.getByLabel("Preview zoom (%)", { exact: true });
  await expect(zoom).toBeVisible({ timeout: 5000 });
  await zoom.fill("150");
  await zoom.blur();
  await expect(zoom).toHaveValue("150");

  await zoom.fill("");
  await zoom.blur();
  await expect(zoom).toHaveValue("150");

  await zoom.fill("225");
  await zoom.press("Escape");
  await expect(zoom).toHaveValue("150");
});

test("preview zoom clamps repeatedly at both editable bounds", async ({
  page,
}) => {
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/image.png"));

  const zoom = page.getByLabel("Preview zoom (%)", { exact: true });
  await expect(zoom).toBeVisible({ timeout: 5000 });
  for (const [raw, normalized] of [
    ["900", "400"],
    ["900", "400"],
    ["5", "10"],
    ["5", "10"],
  ]) {
    await zoom.fill(raw);
    await zoom.blur();
    await expect(zoom).toHaveValue(normalized);
  }
});

test("preview zoom input has room to show the widest percentage value", async ({
  page,
}) => {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/#image");
    await page
      .locator("input[type=file]")
      .setInputFiles(path.resolve("tests/fixtures/image.png"));

    const zoom = page.getByLabel("Preview zoom (%)", { exact: true });
    await expect(zoom).toBeVisible({ timeout: 5000 });
    await zoom.fill("400");
    await zoom.blur();

    const geometry = await zoom.evaluate((input) => {
      const field = input.closest(".preview-zoom-field")!;
      const percent = field.querySelector("span[aria-hidden='true']")!;
      const inputRect = input.getBoundingClientRect();
      const percentRect = percent.getBoundingClientRect();
      const fieldStyle = getComputedStyle(field);
      return {
        inputWidth: inputRect.width,
        inputClientWidth: input.clientWidth,
        inputScrollWidth: input.scrollWidth,
        fieldWidth: field.getBoundingClientRect().width,
        fieldClientWidth: field.clientWidth,
        fieldScrollWidth: field.scrollWidth,
        percentRight: percentRect.right,
        fieldRight: field.getBoundingClientRect().right,
        fieldBorderWidth: fieldStyle.borderTopWidth,
        fieldBorderStyle: fieldStyle.borderTopStyle,
      };
    });
    expect(
      geometry.inputWidth,
      `${width}px geometry ${JSON.stringify(geometry)}`,
    ).toBeGreaterThanOrEqual(42);
    expect(geometry.inputScrollWidth).toBeLessThanOrEqual(
      geometry.inputClientWidth,
    );
    expect(geometry.fieldScrollWidth).toBeLessThanOrEqual(
      geometry.fieldClientWidth,
    );
    expect(geometry.percentRight).toBeLessThanOrEqual(geometry.fieldRight);
    expect(geometry.fieldBorderStyle).toBe("none");
    expect(geometry.fieldBorderWidth).toBe("0px");
  }
});
