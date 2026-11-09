import { test, expect } from "@playwright/test";

test.use({ serviceWorkers: "block" });

test("a failed editor module shows recovery actions without removing the app shell or local storage", async ({
  page,
}) => {
  let intercepted = 0;
  await page.route("**/assets/Editor-*.js", (route) => {
    intercepted++;
    return route.fulfill({
      status: 200,
      contentType: "text/javascript",
      body: "export {};",
    });
  });
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("recovery-test", "keep"));
  await page.getByRole("button", { name: "Video", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Editor failed to load", exact: true }),
  ).toBeVisible();
  expect(intercepted).toBeGreaterThan(0);
  await expect(
    page.getByRole("button", { name: "Reload application", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Back to tools", exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("recovery-test"))).toBe(
    "keep",
  );
  await page.unroute("**/assets/Editor-*.js");
  await page
    .getByRole("button", { name: "Reload application", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Video editor", exact: true }),
  ).toBeVisible();
});
