import { expect, test } from "@playwright/test";

test("sidebar categories expose direct tool links and keep the current link marked", async ({
  page,
}) => {
  await page.goto("/#home");
  const sidebar = page.getByRole("navigation", { name: "Workspace" });
  for (const category of [
    { name: "Image", tool: "Crop image", hash: "#crop-image" },
    { name: "Video", tool: "Trim video", hash: "#trim-video" },
    { name: "Audio", tool: "Trim audio", hash: "#trim-audio" },
  ]) {
    await sidebar
      .getByRole("button", { name: category.name, exact: true })
      .click();
    const link = sidebar.getByRole("link", {
      name: category.tool,
      exact: true,
    });
    await link.focus();
    await link.press("Enter");
    await expect(page).toHaveURL(new RegExp(`${category.hash}$`));
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(
      page.getByRole("heading", { name: category.tool, exact: true }),
    ).toBeVisible();
  }
  await expect(page.locator(".timeline")).toHaveCount(0);
  await page.screenshot({ path: "validation/sidebar-desktop-audio-light.png" });
  await sidebar.getByRole("button", { name: "Audio", exact: true }).click();
  await expect(page.getByRole("link", { name: /Audio studio/i })).toHaveCount(
    0,
  );
});

test("expanded sidebar tool links touch their category header", async ({
  page,
}) => {
  await page.goto("/#crop-image");
  const sidebar = page.getByRole("navigation", { name: "Workspace" });
  const panel = page.locator("#sidebar-images");
  await expect(
    sidebar.getByRole("link", { name: "Crop image", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Crop image", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      panel.evaluate((element) => {
        const header = element.parentElement?.querySelector(":scope > button");
        const child = element.querySelector(".sidebar-tools a");
        if (!header || !child) return Number.NaN;
        return (
          child.getBoundingClientRect().top -
          header.getBoundingClientRect().bottom
        );
      }),
    )
    .toBe(0);
  await page.screenshot({ path: "validation/sidebar-image-expanded-light.png" });
});

test("catalog category tabs navigate to their category hashes", async ({
  page,
}) => {
  await page.goto("/#home");
  const tabs = page.getByRole("tablist", { name: "Tool category" });
  for (const category of [
    { name: "Image", hash: "#images" },
    { name: "Video", hash: "#videos" },
    { name: "Audio", hash: "#audios" },
    { name: "All tools", hash: "#home" },
  ]) {
    const tab = tabs.getByRole("tab", { name: category.name, exact: true });
    await tab.click();
    await expect(page).toHaveURL(new RegExp(`${category.hash}$`));
    await expect(tab).toHaveAttribute("aria-selected", "true");
  }
});

test("keyboard category navigation keeps focus on the selected tab", async ({
  page,
}) => {
  await page.goto("/#home");
  const tabs = page.getByRole("tablist", { name: "Tool category" });
  const image = tabs.getByRole("tab", { name: "Image", exact: true });
  await tabs.getByRole("tab", { name: "All tools", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/#images$/);
  await expect(image).toBeFocused();
});

test.describe("touch navigation", () => {
  test.use({ hasTouch: true });
  test("mobile sidebar names its icons and opens individual audio tools without page overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 770 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/#audios");
    await page.getByRole("button", { name: "Dark mode" }).click();
    const nav = page.getByRole("navigation", { name: "Workspace" });
    const audio = nav.getByRole("button", { name: "Audio", exact: true });
    await expect(audio).toHaveAttribute("aria-expanded", "true");
    await audio.tap();
    await expect(audio).toHaveAttribute("aria-expanded", "false");
    await expect(page).toHaveURL(/#audios$/);
    await audio.tap();
    await expect(audio).toHaveAttribute("aria-expanded", "true");
    const denoise = nav.getByRole("link", {
      name: "Denoise speech",
      exact: true,
    });
    await denoise.focus();
    await denoise.press("Enter");
    await expect(page).toHaveURL(/#denoise-speech$/);
    await expect(
      page.getByRole("heading", { name: "Denoise speech", exact: true }),
    ).toBeVisible();
    await expect(denoise).toHaveAttribute("aria-current", "page");
    expect((await denoise.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    await page.screenshot({ path: "validation/sidebar-mobile-audio-dark.png" });
    await page.reload();
    await expect(denoise).toBeInViewport({ ratio: 0.99 });
  });
});

test("sidebar categories toggle with click or Space without changing the route", async ({
  page,
}) => {
  await page.goto("/#home");
  const nav = page.getByRole("navigation", { name: "Workspace" });
  for (const name of [
    "Image",
    "Video",
    "Audio",
  ]) {
    const category = nav.getByRole("button", { name, exact: true });
    await category.click();
    await expect(category).toHaveAttribute("aria-expanded", "true");
    await category.click();
    await expect(category).toHaveAttribute("aria-expanded", "false");
    await expect(page).toHaveURL(/#home$/);
    await expect(category).toBeFocused();
    await expect(nav.getByRole("link")).toHaveCount(0);
    await category.press("Space");
    await expect(category).toHaveAttribute("aria-expanded", "true");
    await expect(nav.getByRole("link").first()).toBeVisible();
  }
});

test("collapsing a category keeps the open tool and its source file", async ({
  page,
}) => {
  await page.goto("/#convert");
  await page
    .getByLabel("Choose image", { exact: true })
    .setInputFiles("tests/fixtures/image.png");
  const download = page.getByRole("button", {
    name: "Download converted image",
    exact: true,
  });
  await expect(download).toBeEnabled();
  const image = page
    .getByRole("navigation", { name: "Workspace" })
    .getByRole("button", { name: "Image", exact: true });
  await image.click();
  await expect(image).toHaveAttribute("aria-expanded", "false");
  await expect(page).toHaveURL(/#convert$/);
  await expect(download).toBeEnabled();
});

test("sidebar panel transitions run in both directions and respect reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/#home");
  const category = page
    .getByRole("navigation", { name: "Workspace" })
    .getByRole("button", { name: "Image", exact: true });
  const panel = page.locator("#sidebar-images");
  await panel.evaluate((element) => {
    element.addEventListener("transitionrun", (event) => {
      if ((event as TransitionEvent).propertyName === "grid-template-rows") {
        element.setAttribute(
          "data-transition-observed",
          element.hasAttribute("data-open") ? "opened" : "closed",
        );
      }
    });
  });
  await category.click();
  await expect(panel).toHaveAttribute("data-transition-observed", "opened");
  await expect
    .poll(() =>
      panel.evaluate((element) => element.getBoundingClientRect().height),
    )
    .toBeGreaterThan(200);
  await category.click();
  await expect(panel).toHaveAttribute("data-transition-observed", "closed");
  await expect
    .poll(() =>
      panel.evaluate((element) => element.getBoundingClientRect().height),
    )
    .toBe(0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(panel).toHaveCSS("transition-property", "none");
  await category.press("Space");
  await expect(category).toHaveAttribute("aria-expanded", "true");
  await expect(panel).toHaveAttribute("data-transition-observed", "closed");
});
