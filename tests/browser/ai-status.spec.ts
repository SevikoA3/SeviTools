import { test, expect } from "@playwright/test";

test("AI status lists all four integrated local models with honest limits", async ({
  page,
}) => {
  await page.goto("/#ai");
  await expect(
    page.getByRole("heading", { name: "Local AI, with clear limits." }),
  ).toBeVisible();
  await expect(page.locator(".model-card")).toHaveCount(4);
  await expect(page.getByText("READY · LIMITED", { exact: true })).toHaveCount(
    4,
  );
  await expect(page.getByText(/Real-ESRGAN|YouTube|BLOCKED/i)).toHaveCount(0);
  await expect(
    page.getByText(
      "Image/frame descriptions are available in the editor after explicit download.",
      { exact: false },
    ),
  ).toBeVisible();
  await expect(
    page.getByText("Results may be wrong", { exact: false }),
  ).toBeVisible();
});
