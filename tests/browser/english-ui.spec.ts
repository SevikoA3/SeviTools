import { test, expect } from "@playwright/test";

test("home, storage, and AI status use English copy", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Tools for your media." }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Search tools" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Storage", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Local storage" }),
  ).toBeVisible();
  await expect(page.getByText(/MiB used of estimated/)).toBeVisible();

  await page.getByRole("button", { name: "Local AI", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Local AI, with clear limits." }),
  ).toBeVisible();
  await expect(
    page.getByText("No model is downloaded automatically", {
      exact: false,
    }),
  ).toBeVisible();
});

test("editor controls and timeline expose English accessible names", async ({
  page,
}) => {
  await page.goto("/#video");
  await expect(
    page.getByRole("button", { name: "Back to tools" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save project" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Export file" })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Video and audio timeline" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", {
      name: "Tracks, scroll horizontally to see more time",
    }),
  ).toBeVisible();
  await expect(page.getByRole("group", { name: "Add track" })).toBeVisible();
  await expect(
    page.getByRole("separator", { name: "Timeline height" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add video track" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add audio track" }),
  ).toBeVisible();
  await expect(page.getByLabel("Playhead (HH:MM:SS)")).toBeVisible();
});
