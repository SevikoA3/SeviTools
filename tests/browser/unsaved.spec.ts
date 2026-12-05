import { test, expect } from "@playwright/test";
import path from "node:path";

test("declining navigation preserves the editor and unsaved changes; saving removes guard until the next edit", async ({
  page,
}) => {
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/image.png"));
  await page.getByLabel("Position X (px)", { exact: true }).fill("13.7");
  await page.getByLabel("Position X (px)", { exact: true }).blur();
  const dialogs: string[] = [];
  page.on("dialog", async (dialog) => {
    dialogs.push(dialog.type());
    await dialog.dismiss();
  });
  await page.getByRole("button", { name: "Video", exact: true }).click();
  await expect(page).toHaveURL(/#image$/);
  expect(dialogs).toEqual(["confirm"]);
  await expect(page.getByLabel("Position X (px)", { exact: true })).toHaveValue(
    "13.7",
  );
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await expect(page.locator(".editor-status")).toContainText(
    "saved in this browser",
  );
  await page.getByRole("button", { name: "Video", exact: true }).click();
  await expect(page).toHaveURL(/#videos$/);
  expect(dialogs).toEqual(["confirm"]);
});

test("browser reload warns, cancel preserves edits, and replacing an image or restoring requires consent", async ({
  page,
}) => {
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/image.png"));
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await expect(page.locator(".editor-status")).toContainText(
    "saved in this browser",
  );
  await page.getByLabel("Position X (px)", { exact: true }).fill("42");
  await page.getByLabel("Position X (px)", { exact: true }).blur();
  const dialogs: string[] = [];
  page.on("dialog", async (dialog) => {
    dialogs.push(dialog.type());
    await dialog.dismiss();
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Page.reload");
  await expect.poll(() => dialogs).toEqual(["beforeunload"]);
  await expect(page.getByLabel("Position X (px)", { exact: true })).toHaveValue(
    "42",
  );
  await page
    .getByRole("button", { name: "Restore project", exact: true })
    .click();
  expect(dialogs).toEqual(["beforeunload", "confirm"]);
  await expect(page.getByLabel("Position X (px)", { exact: true })).toHaveValue(
    "42",
  );
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/image.png"));
  expect(dialogs).toEqual(["beforeunload", "confirm", "confirm"]);
  await expect(page.getByLabel("Position X (px)", { exact: true })).toHaveValue(
    "42",
  );
});

test("accepting navigation leaves the editor; skip link focuses content instead of unmounting", async ({
  page,
}) => {
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/image.png"));
  const dialogs: string[] = [];
  page.on("dialog", async (dialog) => {
    dialogs.push(dialog.type());
    await dialog.accept();
  });
  await page
    .getByRole("link", { name: "Skip to content", exact: true })
    .focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Image editor", exact: true }),
  ).toBeVisible();
  expect(dialogs).toEqual([]);
  await page.getByRole("link", { name: "SeviTools home", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Tools for your media.", exact: true }),
  ).toBeVisible();
  expect(dialogs).toEqual(["confirm"]);
});
