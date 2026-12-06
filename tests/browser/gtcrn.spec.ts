import { test, expect } from "@playwright/test";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { GTCRN } from "../../src/ai/gtcrn-manifest";
import {
  expectLocalRequests,
  expectPinnedDownloads,
  recordRequests,
} from "./model-network";
test("the editor and standalone tool share the offline GTCRN cache", async ({
  page,
  context,
}) => {
  const network = recordRequests(page);
  await page.goto("/#audio");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/ai/gtcrn/noisy.wav"));
  const install = page.getByRole("button", { name: /^Download GTCRN/ });
  await expect(install).toBeVisible({ timeout: 2000 });
  expectLocalRequests(network);
  await install.click();
  const run = page.getByRole("button", {
    name: "Denoise speech clip → WAV",
    exact: true,
  });
  await expect(run).toBeEnabled({ timeout: 90000 });
  expectPinnedDownloads(
    network,
    GTCRN.files.map((file) => file.url),
  );
  network.length = 0;
  for (const [label, value] of [
    ["Timeline start (s)", "5"],
    ["Source in (s)", "0.5"],
    ["Source out (s)", "8"],
    ["Fade-in (s)", "0.5"],
    ["Fade-out (s)", "1"],
  ]) {
    await page.getByLabel(label, { exact: true }).fill(value);
    await page.getByLabel(label, { exact: true }).blur();
  }
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await run.click();
  const panel = page.getByRole("region", {
    name: "Local speech denoising",
    exact: true,
  });
  await expect(
    panel.getByRole("button", {
      name: "Download 16 kHz mono WAV",
      exact: true,
    }),
  ).toBeEnabled({ timeout: 10000 });
  await expect(
    panel.getByLabel("Listen to GTCRN denoised result", { exact: true }),
  ).toHaveAttribute("src", /^blob:/);
  const downloading = page.waitForEvent("download");
  await panel
    .getByRole("button", { name: "Download 16 kHz mono WAV", exact: true })
    .click();
  const file = path.resolve("tests/fixtures/gtcrn-speech.wav");
  await (await downloading).saveAs(file);
  const result = JSON.parse(
    execFileSync(
      "python3",
      [path.resolve("scripts/check-gtcrn-output.py"), file, "0.5", "8"],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          GTCRN_REFERENCE_DIR: path.resolve("tests/fixtures/ai/gtcrn"),
        },
      },
    ),
  );
  expect(result.rate).toBe(16000);
  expect(result.channels).toBe(1);
  expect(result.improvementDb).toBeGreaterThan(4);
  expect(result.quietOutputRMS).toBeLessThan(result.quietInputRMS * 0.2);
  expect(Math.abs(result.shiftSamples)).toBeLessThanOrEqual(1);
  await panel
    .getByRole("button", { name: "Use WAV in clip", exact: true })
    .click();
  await expect(page.locator(".editor-status")).toContainText("GTCRN");
  await expect(panel.locator("audio")).toHaveCount(0);
  for (const [label, value] of [
    ["Timeline start (s)", "5"],
    ["Source in (s)", "0.5"],
    ["Source out (s)", "8"],
    ["Fade-in (s)", "0.5"],
    ["Fade-out (s)", "1"],
  ])
    await expect(page.getByLabel(label, { exact: true })).toHaveValue(value);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByLabel("Volume", { exact: true })).toBeVisible();
  await run.click();
  await expect(
    panel.getByRole("button", { name: "Cancel GTCRN", exact: true }),
  ).toBeEnabled();
  await panel
    .getByRole("button", { name: "Cancel GTCRN", exact: true })
    .click();
  await expect(run).toBeEnabled();
  await expect(panel.getByRole("status")).toContainText(
    "Processing was canceled.",
  );
  page.once("dialog", (d) => d.accept());
  await page.goto("/#denoise-speech");
  await page
    .getByLabel("Choose local audio")
    .setInputFiles("tests/fixtures/ai/gtcrn/noisy.wav");
  await page
    .getByRole("button", { name: "Denoise speech", exact: true })
    .click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download 16 kHz mono WAV" }).click();
  const standalone = JSON.parse(
    execFileSync(
      "python3",
      ["scripts/check-gtcrn-output.py", (await (await download).path())!],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          GTCRN_REFERENCE_DIR: path.resolve("tests/fixtures/ai/gtcrn"),
        },
      },
    ),
  );
  expect(standalone.rate).toBe(16000);
  expect(standalone.channels).toBe(1);
  expect(standalone.frames).toBe(167680);
  expect(standalone.improvementDb).toBeGreaterThan(4);
  await expect(
    page.getByRole("button", { name: "Use WAV in clip" }),
  ).toHaveCount(0);
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Delete GTCRN cache", exact: true })
    .click();
  await expect(install).toBeVisible();
  expectLocalRequests(network);
});
