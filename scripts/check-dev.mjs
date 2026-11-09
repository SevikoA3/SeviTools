import { chromium, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";

const base = process.env.DEV_URL || "http://127.0.0.1:5173";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const [kind, heading, file] of [
    ["image", "Image editor", "image.png"],
    ["video", "Video editor", "video.mp4"],
    ["audio", "Audio studio", "voice.wav"],
  ]) {
    await page.goto(`${base}/#${kind}`);
    await expect(
      page.getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
    await page
      .locator("input[type=file]")
      .setInputFiles(
        fileURLToPath(new URL(`../tests/fixtures/${file}`, import.meta.url)),
      );
    await expect(page.locator(".editor-status")).toContainText("is ready.");
    console.log(`${kind}: editor and local import passed`);
  }
  // Keep the exact module URL from the user report in the regression check.
  const exports = await page.evaluate(async () =>
    Object.keys(await import("/src/ui/Timeline.tsx?t=1794068782277")),
  );
  expect(exports).toEqual(["Timeline", "Waveform"]);
  expect(errors).toEqual([]);
  console.log(
    JSON.stringify({
      base,
      reportedModuleExports: exports,
      pageErrors: errors,
    }),
  );
} finally {
  await browser.close();
}
