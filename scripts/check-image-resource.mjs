import { chromium, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFile, writeFile, unlink } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import path from "node:path";

const source = path.resolve("validation/image-resource-4096.png");
execFileSync("python3", [
  "-c",
  "from PIL import Image; import random,sys; Image.frombytes('RGB',(4096,4096),random.Random(42).randbytes(4096*4096*3)).save(sys.argv[1],format='PNG')",
  source,
]);
const sourceBytes = (await readFile(source)).byteLength;
const results = [];
try {
  for (const route of ["compress", "batch-convert"]) {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
      args: ["--no-sandbox"],
    });
    try {
      const session = await browser.newBrowserCDPSession();
      const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
      });
      await page.addInitScript(() => {
        window.imageLongTasks = [];
        new PerformanceObserver((list) => {
          window.imageLongTasks.push(
            ...list.getEntries().map(({ duration }) => duration),
          );
        }).observe({ type: "longtask", buffered: true });
        const NativeWorker = window.Worker;
        window.imageWorkers = { active: 0, peak: 0 };
        window.Worker = class extends NativeWorker {
          counted = true;
          constructor(...args) {
            super(...args);
            window.imageWorkers.active++;
            window.imageWorkers.peak = Math.max(
              window.imageWorkers.peak,
              window.imageWorkers.active,
            );
          }
          terminate() {
            if (this.counted) {
              window.imageWorkers.active--;
              this.counted = false;
            }
            super.terminate();
          }
        };
      });
      // Sum sampled RSS for this fresh browser's own processes. Shared pages
      // can be counted more than once; this is not a precise memory high-water mark.
      let sampledRssBytes = 0;
      let sample = Promise.resolve();
      const sampleMemory = async () => {
        const { processInfo } = await session.send("SystemInfo.getProcessInfo");
        const bytes = await Promise.all(
          processInfo.map(async ({ id }) => {
            try {
              const stat = await readFile(`/proc/${id}/status`, "utf8");
              return Number(stat.match(/^VmRSS:\s+(\d+) kB/m)?.[1] ?? 0) * 1024;
            } catch {
              return 0;
            }
          }),
        );
        sampledRssBytes = Math.max(
          sampledRssBytes,
          bytes.reduce((a, b) => a + b, 0),
        );
      };
      const timer = setInterval(() => {
        sample = sample.then(sampleMemory);
      }, 100);
      try {
        await page.goto(`http://127.0.0.1:4180/#${route}`);
        const start = performance.now();
        await page
          .locator('input[type="file"]')
          .setInputFiles(route === "compress" ? source : Array(5).fill(source));
        const report = {
          route,
          sourcePixels: 4096 * 4096,
          sourceBytes,
          files: route === "compress" ? 1 : 5,
        };
        if (route === "compress") {
          await expect(
            page.getByLabel("Compression width (px)", { exact: true }),
          ).toHaveValue("4096");
          report.firstImportMs = performance.now() - start;
          const encodeStart = performance.now();
          await page
            .getByRole("button", { name: "Estimate size", exact: true })
            .click();
          const downloadButton = page.getByRole("button", {
            name: "Download compressed image",
            exact: true,
          });
          await expect(downloadButton).toBeEnabled({ timeout: 60000 });
          report.defaultPngEncodeMs = performance.now() - encodeStart;
          report.defaultPngBytes = Number(
            await page
              .getByLabel("Encoded size in bytes", { exact: true })
              .textContent(),
          );
          const pending = page.waitForEvent("download");
          await downloadButton.click();
          const output = await (await pending).path();
          report.outputOracle = JSON.parse(
            execFileSync("python3", [
              "-c",
              "from PIL import Image; import json,sys; a=Image.open(sys.argv[1]); b=Image.open(sys.argv[2]); print(json.dumps({'format':b.format,'size':b.size,'samePixels':a.convert('RGBA').tobytes()==b.convert('RGBA').tobytes()}))",
              source,
              output,
            ]).toString(),
          );
          expect(report.outputOracle).toEqual({
            format: "PNG",
            size: [4096, 4096],
            samePixels: true,
          });
          await page
            .getByLabel("Compression format", { exact: true })
            .selectOption("image/jpeg");
          await page
            .getByLabel("Compression mode", { exact: true })
            .selectOption("target");
          await page
            .getByLabel("Target size (KiB)", { exact: true })
            .fill("8192");
          const targetStart = performance.now();
          await page
            .getByRole("button", { name: "Estimate size", exact: true })
            .click();
          await expect(downloadButton).toBeEnabled({ timeout: 60000 });
          report.targetJpegEncodeMs = performance.now() - targetStart;
          report.targetJpegBytes = Number(
            await page
              .getByLabel("Encoded size in bytes", { exact: true })
              .textContent(),
          );
          expect(report.targetJpegBytes).toBeLessThanOrEqual(8192 * 1024);
        } else {
          await expect(page.getByRole("listitem")).toHaveCount(5);
          report.queueMs = performance.now() - start;
          const convertStart = performance.now();
          await page
            .getByRole("button", { name: "Convert pending files", exact: true })
            .click();
          await expect(page.locator(".editor-status")).toContainText(
            "Batch finished",
            { timeout: 90000 },
          );
          report.defaultPngBatchMs = performance.now() - convertStart;
          report.status = await page.locator(".editor-status").textContent();
          await expect(page.locator(".editor-status")).toContainText(
            "2 ready · 3 failed",
          );
          await expect(
            page.getByRole("button", { name: "Download", exact: true }),
          ).toHaveCount(2);
        }
        await sampleMemory();
        report.sampledBrowserRssBytes = sampledRssBytes;
        report.maximumRendererLongTaskMs = await page.evaluate(() =>
          Math.max(0, ...window.imageLongTasks),
        );
        report.workers = await page.evaluate(() => window.imageWorkers);
        expect(report.workers).toEqual({ active: 0, peak: 1 });
        report.limits =
          "Fresh Chromium per route, first import/default PNG included, on-disk 16,777,216-pixel seeded-noise fixture. RSS sampled every 100 ms across reported browser processes, shared pages may be double counted and transients may be missed. Not precise peak memory, whole-device or physical-phone evidence. Batch source total stays below 256 MiB and retained-result cap is exercised.";
        results.push(report);
      } finally {
        clearInterval(timer);
        await sample;
      }
    } finally {
      await browser.close();
    }
  }
  await writeFile(
    path.resolve("validation/image-workflows-resource.json"),
    JSON.stringify(results, null, 2) + "\n",
  );
  console.log(JSON.stringify(results, null, 2));
} finally {
  await unlink(source);
}
