import { test, expect } from "@playwright/test";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { SELFIE } from "../../src/ai/selfie-manifest";
import {
  expectLocalRequests,
  expectPinnedDownloads,
  recordRequests,
} from "./model-network";

test("SelfieSegmenter requires consent, removes actual person background offline, exports alpha and keeps source pixels", async ({
  page,
  context,
}) => {
  const requests = recordRequests(page);
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/ai/mirage/astronaut.png"));
  const install = page.getByRole("button", {
    name: /^Download SelfieSegmenter/,
  });
  await expect(install).toBeVisible({ timeout: 3000 });
  expectLocalRequests(requests);
  await install.click();
  const run = page.getByRole("button", {
    name: "Remove people background → PNG",
    exact: true,
  });
  await expect(run).toBeEnabled({ timeout: 90000 });
  expectPinnedDownloads(
    requests,
    SELFIE.files.map((file) => file.url),
  );
  requests.length = 0;
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await run.click();
  await expect(
    page.getByRole("img", {
      name: "Transparent PNG with people background removed",
      exact: true,
    }),
  ).toBeVisible({ timeout: 20000 });
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download transparent PNG", exact: true })
    .click();
  const output = path.resolve("tests/fixtures/selfie-astronaut.png");
  await (await download).saveAs(output);
  const info = JSON.parse(
    execFileSync(
      "python3",
      [
        "-c",
        `from PIL import Image;import json
im=Image.open(${JSON.stringify(output)});a=im.getchannel('A');print(json.dumps({'size':im.size,'person':[a.getpixel((200,110)),a.getpixel((240,330))],'background':[a.getpixel((10,10)),a.getpixel((500,200))]}))`,
      ],
      { encoding: "utf8" },
    ),
  );
  expect(info.size).toEqual([512, 512]);
  expect(info.person.every((v: number) => v > 240)).toBe(true);
  expect(info.background.every((v: number) => v < 15)).toBe(true);
  expectLocalRequests(requests);
  await page
    .getByRole("button", { name: "Use PNG in project", exact: true })
    .click();
  await expect(page.locator(".editor-status")).toContainText(
    "Transparent PNG applied",
  );
  const exportDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  await (
    await exportDownload
  ).saveAs(path.resolve("tests/fixtures/selfie-applied.png"));
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  const original = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const result = await original;
  expect(
    execFileSync("sha256sum", [(await result.path())!], {
      encoding: "utf8",
    }).split(" ")[0],
  ).toBe("88431cd9653ccd539741b555fb0a46b61558b301d4110412b5bc28b5e3ea6cb5");
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Delete SelfieSegmenter cache", exact: true })
    .click();
  await expect(install).toBeVisible();
});

test("SelfieSegmenter rejects corrupt runtime, cancellation clears partial installation, retry works", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "serviceWorker", { value: undefined }),
  );
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/ai/mirage/astronaut.png"));
  const install = page.getByRole("button", {
    name: /^Download SelfieSegmenter/,
  });
  await page.route(SELFIE.files[0].url, (r) =>
    r.fulfill({ body: "wrong", contentType: "text/javascript" }),
  );
  await install.click();
  await expect(
    page.getByRole("status", { name: "SelfieSegmenter status", exact: true }),
  ).toContainText(/size|checksum/i);
  expect(
    await page.evaluate(async () =>
      (await caches.keys()).filter((k) => k.includes("model-selfie")),
    ),
  ).toEqual([]);
  await page.unroute(SELFIE.files[0].url);
  let release!: () => void;
  const held = new Promise<void>((r) => {
    release = r;
  });
  await page.route(SELFIE.files[2].url, async (r) => {
    await held;
    await r.continue().catch(() => {});
  });
  await install.click();
  await page
    .getByRole("button", { name: "Cancel SelfieSegmenter", exact: true })
    .click();
  release();
  await expect(install).toBeEnabled();
  await expect(
    page.getByRole("status", { name: "SelfieSegmenter status", exact: true }),
  ).toContainText("Processing was canceled.");
  expect(
    await page.evaluate(async () =>
      (await caches.keys()).filter((k) => k.includes("model-selfie")),
    ),
  ).toEqual([]);
  await page.unroute(SELFIE.files[2].url);
  await install.click();
  await expect(
    page.getByRole("button", {
      name: "Remove people background → PNG",
      exact: true,
    }),
  ).toBeEnabled({ timeout: 90000 });
});
