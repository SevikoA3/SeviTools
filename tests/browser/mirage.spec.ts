import { test, expect } from "@playwright/test";
import path from "node:path";
import { readFileSync } from "node:fs";
import { MIRAGE_FILES } from "../../src/ai/mirage-manifest";
import {
  expectLocalRequests,
  expectPinnedDownloads,
  recordRequests,
} from "./model-network";

test("Mirage downloads only by consent, infers real cached image offline, exports JSON and deletes model cache", async ({
  page,
  context,
}) => {
  const requests = recordRequests(page);
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("validation/models/mirage/coffee.png"));
  await expect(
    page.getByRole("button", {
      name: "Download Mirage · 22.9 MB",
      exact: true,
    }),
  ).toBeVisible();
  expect(
    await page.evaluate(async () =>
      (await caches.keys()).filter((x) => x.startsWith("sevitools-model-")),
    ),
  ).toEqual([]);
  expectLocalRequests(requests);
  await page
    .getByRole("button", { name: "Download Mirage · 22.9 MB", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Analyze image / frame", exact: true }),
  ).toBeEnabled({ timeout: 90000 });
  expectPinnedDownloads(
    requests,
    MIRAGE_FILES.map((file) => file.url),
  );
  requests.length = 0;
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page
    .getByRole("button", { name: "Analyze image / frame", exact: true })
    .click();
  const result = page.getByLabel("Mirage JSON result", { exact: true });
  await expect(result).toContainText("coffee", { timeout: 20000 });
  expectLocalRequests(requests);
  const first = JSON.parse(await result.innerText());
  expect(first.objects.some((x: { name: string }) => x.name === "coffee")).toBe(
    true,
  );
  expect(first.scene.setting).toContain("table");
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download JSON result", exact: true })
    .click();
  const file = await downloading,
    output = path.resolve("tests/fixtures/mirage-coffee.json");
  await file.saveAs(output);
  expect(JSON.parse(readFileSync(output, "utf8"))).toEqual(first);
  await page
    .getByRole("button", { name: "Analyze image / frame", exact: true })
    .click();
  await expect(result).toContainText("coffee", { timeout: 20000 });
  await expect(
    page.getByRole("button", { name: "Analyze image / frame", exact: true }),
  ).toBeEnabled();
  await page.getByLabel("Rotation (°)", { exact: true }).fill("13.7");
  await page.getByLabel("Rotation (°)", { exact: true }).blur();
  await expect(result).toHaveCount(0, { timeout: 2000 });
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Delete Mirage cache", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Download Mirage · 22.9 MB",
      exact: true,
    }),
  ).toBeVisible();
  expect(
    await page.evaluate(async () =>
      (await caches.keys()).filter((x) => x.startsWith("sevitools-model-")),
    ),
  ).toEqual([]);
});

test("Mirage uses an actual person image and video playhead composition; cancellation leaves editing usable", async ({
  page,
}) => {
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("validation/models/mirage/astronaut.png"));
  await page
    .getByRole("button", { name: "Download Mirage · 22.9 MB", exact: true })
    .click();
  const analyze = page.getByRole("button", {
    name: "Analyze image / frame",
    exact: true,
  });
  await expect(analyze).toBeEnabled({ timeout: 90000 });
  await analyze.click();
  await page
    .getByRole("button", { name: "Cancel Mirage", exact: true })
    .click();
  await expect(analyze).toBeEnabled();
  await expect(page.getByLabel("Rotation (°)", { exact: true })).toBeEnabled();
  await analyze.click();
  await expect(
    page.getByLabel("Mirage JSON result", { exact: true }),
  ).toContainText(/woman|person|astronaut/, { timeout: 20000 });
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await expect(page.locator(".editor-status")).toContainText(
    "saved in this browser",
  );
  await page.goto("/#video");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/video.mp4"));
  await expect(analyze).toBeEnabled();
  const t = page.getByLabel("Playhead (HH:MM:SS)", { exact: true });
  await t.fill("2");
  await t.blur();
  await analyze.click();
  await expect(
    page.getByLabel("Mirage JSON result", { exact: true }),
  ).toContainText("scene", { timeout: 20000 });
  const value = JSON.parse(
    await page.getByLabel("Mirage JSON result", { exact: true }).innerText(),
  );
  expect(value.scene).toBeTruthy();
});

test("Mirage refuses incorrect model bytes and clears partial cache before retry", async ({
  page,
}) => {
  // Disable service-worker mediation only for this fault-injection test. Normal
  // offline inference is covered above with the real production service worker.
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "serviceWorker", { value: undefined }),
  );
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/image.png"));
  await page.route(MIRAGE_FILES[0].url, (r) =>
    r.fulfill({ contentType: "text/javascript", body: "corrupted" }),
  );
  await page
    .getByRole("button", { name: "Download Mirage · 22.9 MB", exact: true })
    .click();
  await expect(
    page.getByRole("status", { name: "Mirage status", exact: true }),
  ).toContainText(/checksum|size/i);
  expect(
    await page.evaluate(async () =>
      (await caches.keys()).filter((x) => x.startsWith("sevitools-model-")),
    ),
  ).toEqual([]);
  await page.unroute(MIRAGE_FILES[0].url);
  await page
    .getByRole("button", { name: "Download Mirage · 22.9 MB", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Analyze image / frame", exact: true }),
  ).toBeEnabled({ timeout: 90000 });
});
