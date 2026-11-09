import { test, expect } from "@playwright/test";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { BIREFNET } from "../../src/ai/birefnet-manifest";
import {
  expectLocalRequests,
  expectPinnedDownloads,
  recordRequests,
} from "./model-network";
test("BiRefNet runs real general background inference offline, preserves alpha on apply and invalidates stale output", async ({
  page,
  context,
}) => {
  test.setTimeout(300000);
  const network = recordRequests(page);
  await page.goto("/#image");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("validation/models/mirage/coffee.png"));
  const install = page.getByRole("button", { name: /^Download BiRefNet/ });
  await expect(install).toBeVisible({ timeout: 2000 });
  expectLocalRequests(network);
  await install.click();
  const run = page.getByRole("button", {
    name: "Remove general objects background → PNG",
    exact: true,
  });
  await expect(run).toBeEnabled({ timeout: 180000 });
  expectPinnedDownloads(
    network,
    BIREFNET.files.map((file) => file.url),
  );
  network.length = 0;
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await run.click();
  await expect(
    page.getByRole("img", {
      name: "Transparent PNG with general objects background removed",
      exact: true,
    }),
  ).toBeVisible({ timeout: 30000 });
  const panel = page.getByRole("region", {
    name: "Local general objects background removal",
    exact: true,
  });
  const download = page.waitForEvent("download");
  await panel
    .getByRole("button", { name: "Download transparent PNG", exact: true })
    .click();
  const file = path.resolve("tests/fixtures/birefnet-coffee.png");
  await (await download).saveAs(file);
  const info = JSON.parse(
    execFileSync(
      "python3",
      [
        "-c",
        `from PIL import Image;import json
im=Image.open(${JSON.stringify(file)});a=im.getchannel('A');print(json.dumps({'size':im.size,'object':[a.getpixel((275,180)),a.getpixel((320,260))],'background':[a.getpixel((10,10)),a.getpixel((580,380))]}))`,
      ],
      { encoding: "utf8" },
    ),
  );
  expect(info.size).toEqual([600, 400]);
  expect(info.object.every((v: number) => v > 230)).toBe(true);
  expect(info.background.every((v: number) => v < 30)).toBe(true);
  await panel
    .getByRole("button", { name: "Use PNG in project", exact: true })
    .click();
  await expect(page.locator(".editor-status")).toContainText(
    "Transparent PNG applied",
  );
  const exporting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const applied = await exporting;
  expect(
    execFileSync("sha256sum", [(await applied.path())!], {
      encoding: "utf8",
    }).split(" ")[0],
  ).toBe(execFileSync("sha256sum", [file], { encoding: "utf8" }).split(" ")[0]);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await run.click();
  await expect(
    page.getByRole("button", { name: "Cancel BiRefNet", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Cancel BiRefNet", exact: true })
    .click();
  await expect(run).toBeEnabled();
  await expect(panel.getByRole("status")).toContainText(
    "Processing was canceled.",
  );
  await expect(panel.getByRole("img")).toHaveCount(0);
  await run.click();
  await expect(panel.getByRole("img")).toBeVisible({ timeout: 30000 });
  await page
    .getByRole("spinbutton", { name: "Rotation (°)", exact: true })
    .fill("13.7");
  await page
    .getByRole("spinbutton", { name: "Rotation (°)", exact: true })
    .press("Tab");
  await expect(panel.getByRole("img")).toHaveCount(0);
  page.once("dialog", (d) => d.accept());
  await panel
    .getByRole("button", { name: "Delete BiRefNet cache", exact: true })
    .click();
  await expect(install).toBeVisible();
  expectLocalRequests(network);
});
