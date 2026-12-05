import { expect, test } from "@playwright/test";

test("catalog and search open the same dedicated converter page", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("link", { name: /image converter choose an image/i })
    .click();
  await expect(page).toHaveURL(/#convert$/);
  await expect(
    page.getByRole("heading", { name: "Image converter", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveTitle("Image converter · SeviTools");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Image converter", exact: true }),
  ).toBeVisible();
  await page.goBack();
  await page.getByRole("button", { name: "Open tool search" }).click();
  await page
    .getByRole("combobox", { name: "Search commands" })
    .fill("Extract frame");
  await page.getByRole("combobox", { name: "Search commands" }).press("Enter");
  await expect(page).toHaveURL(/#frame$/);
  await expect(
    page.getByRole("heading", { name: "Extract frame", exact: true }),
  ).toBeVisible();
});

test("legacy MP4 link offers two independently reachable workflows", async ({
  page,
}) => {
  await page.goto("/#media-convert");
  await page.getByRole("link", { name: "Extract audio", exact: true }).click();
  await expect(page).toHaveURL(/#extract-audio$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Extract audio", exact: true }),
  ).toBeVisible();
  await page.goBack();
  await page
    .getByRole("link", { name: "Video converter", exact: true })
    .click();
  await expect(page).toHaveURL(/#video-convert$/);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Video converter",
      exact: true,
    }),
  ).toBeVisible();
});
