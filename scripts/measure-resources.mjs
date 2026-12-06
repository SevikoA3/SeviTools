// Fresh Chrome processes, real production entry points. Linux process-tree RSS is
// sampled, not a certified allocator peak or a physical-phone benchmark.
import { chromium, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
const fixture = path.resolve("validation/resource-fixtures");
await mkdir(fixture, { recursive: true });
execFileSync("python3", [
  "-c",
  `from PIL import Image
im=Image.new('RGB',(4096,4096),(40,120,210));im.save(${JSON.stringify(path.join(fixture, "16mp.png"))})`,
]);
for (const [name, seconds] of [
  ["long", 180],
  ["near-budget", 81.8],
  ["over-budget", 81.9],
])
  execFileSync("ffmpeg", [
    "-y",
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    `sine=frequency=440:sample_rate=48000:duration=${seconds}`,
    "-ac",
    "2",
    "-c:a",
    "pcm_s16le",
    path.join(fixture, `${name}.wav`),
  ]);

async function rssTree(pid) {
  const entries = await readdir("/proc");
  const records = [];
  await Promise.all(
    entries
      .filter((x) => /^\d+$/.test(x))
      .map(async (x) => {
        try {
          const s = await readFile(`/proc/${x}/status`, "utf8");
          records.push({
            pid: Number(x),
            ppid: Number(s.match(/^PPid:\s+(\d+)/m)?.[1]),
            rss: Number(s.match(/^VmRSS:\s+(\d+)/m)?.[1] || 0) * 1024,
          });
        } catch {}
      }),
  );
  const ids = new Set([pid]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const x of records)
      if (ids.has(x.ppid) && !ids.has(x.pid)) {
        ids.add(x.pid);
        changed = true;
      }
  }
  return records.filter((x) => ids.has(x.pid)).reduce((n, x) => n + x.rss, 0);
}

const results = [];
const base = process.env.RESOURCE_URL || "http://127.0.0.1:4175";
for (const kind of ["image", "audio", "mirage", "selfie", "birefnet"]) {
  const server = await chromium.launchServer({
    executablePath: "/usr/bin/google-chrome",
    args: ["--no-sandbox"],
  });
  const browser = await chromium.connect(server.wsEndpoint()),
    page = await browser.newPage();
  let peak = 0,
    sampling = false;
  const sample = async () => {
    if (sampling) return;
    sampling = true;
    try {
      peak = Math.max(peak, await rssTree(server.process().pid));
    } finally {
      sampling = false;
    }
  };
  await sample();
  const baseline = peak,
    timer = setInterval(() => void sample(), 50);
  const begin = performance.now(),
    requests = [];
  page.on("request", (r) =>
    requests.push({ url: r.url(), method: r.method() }),
  );
  try {
    await page.goto(`${base}/#${kind === 'audio' ? 'audio' : 'image'}`);
    const imports = [];
    if (kind === "mirage" || kind === "selfie" || kind === "birefnet") {
      const name =
        kind === "mirage"
          ? "Mirage"
          : kind === "birefnet"
            ? "BiRefNet"
            : "SelfieSegmenter";
      const imagePath =
        kind === "mirage"
          ? path.resolve("tests/fixtures/ai/mirage/coffee.png")
          : path.join(fixture, "16mp.png");
      await page.locator('input[type="file"]').setInputFiles(imagePath);

      const installStart = performance.now();
      await page
        .getByRole("button", { name: new RegExp("^Unduh " + name + " ·") })
        .click();
      const runName =
        kind === "mirage"
          ? "Analisis gambar / frame"
          : kind === "birefnet"
            ? "Hapus latar umum → PNG"
            : "Hapus latar manusia → PNG";
      const run = page.getByRole("button", { name: runName, exact: true });
      await expect(run).toBeEnabled({ timeout: 30000 });

      const downloadMs = performance.now() - installStart;
      const runs = [];
      for (let index = 0; index < 2; index++) {
        const callStart = performance.now();
        await run.click();
        await expect(
          page.getByRole("status", { name: "Status " + name, exact: true }),
        ).toContainText("Selesai", { timeout: 120000 });
        await expect(run).toBeEnabled();
        runs.push(performance.now() - callStart);
        await sample();
      }

      const scenario =
        kind === "mirage"
          ? "Real coffee composition; explicit cache download; first and repeat inference, new worker per call"
          : "4096×4096 input/output composition, explicit cache download; first and repeat person inference, new worker per call; solid fixture is resource stress, not quality";
      results.push({
        kind,
        scenario,
        downloadMs,
        callMs: runs,
        totalMs: performance.now() - begin,
        sampledChromeTreePeakRSSBytes: peak,
        launchRSSBytes: baseline,
        unexpectedNetwork: requests.filter(
          (request) =>
            request.method !== "GET" ||
            (!request.url.startsWith(base + "/") &&
              !request.url.startsWith("blob:")),
        ),
      });
      console.log(JSON.stringify(results.at(-1)));
      continue;
    } else if (kind === "image") {
      const at = performance.now();
      await page
        .locator("input[type=file]")
        .setInputFiles(path.join(fixture, "16mp.png"));
      await expect(
        page.getByLabel("Rotasi (°)", { exact: true }),
      ).toBeVisible();
      imports.push(performance.now() - at);
      const rotate = page.getByLabel("Rotasi (°)", { exact: true });
      await rotate.fill("13.7");
      await rotate.blur();
    } else {
      for (const name of ["long", "near-budget"]) {
        const at = performance.now();
        await page
          .locator("input[type=file]")
          .setInputFiles(path.join(fixture, `${name}.wav`));
        await expect(page.locator(".editor-status")).toContainText(
          `${name}.wav siap`,
          { timeout: 60000 },
        );
        imports.push(performance.now() - at);
      }
      const at = performance.now();
      await page
        .locator("input[type=file]")
        .setInputFiles(path.join(fixture, "over-budget.wav"));
      await expect(page.locator(".editor-status")).toContainText("96 MiB");
      await expect(page.locator(".timeline-clip")).toHaveCount(2);
      await page.locator(".timeline-clip").first().click();
      for (let i = 1; i <= 22; i++) {
        const playhead = page.getByLabel("Playhead (HH:MM:SS)", { exact: true });
        await playhead.fill(String(i));
        await playhead.blur();
        await page
          .getByRole("button", { name: "Split di playhead", exact: true })
          .click();
        await page.locator(".timeline-clip").nth(i).click();
      }
      await expect(page.locator(".timeline-clip")).toHaveCount(24);
      imports.push({ rejectionAndSplitsMs: performance.now() - at });
    }
    const at = performance.now(),
      downloading = page.waitForEvent("download", { timeout: 180000 });
    await page
      .getByRole("button", { name: "Ekspor file", exact: true })
      .click();
    const file = await downloading;
    await file.saveAs(
      path.join(fixture, `output.${kind === "image" ? "png" : "wav"}`),
    );
    const exportMs = performance.now() - at;
    await sample();
    results.push({
      kind,
      scenario:
        kind === "image"
          ? "4096×4096 source, rotated PNG export"
          : "180s stereo +81.8s stereo PCM, 81.9s rejected, 24 split/overlap clips, 180s WAV export",
      importsMs: imports,
      exportMs,
      totalMs: performance.now() - begin,
      sampledChromeTreePeakRSSBytes: peak,
      launchRSSBytes: baseline,
      unexpectedNetwork: requests.filter(
        (r) => r.method !== "GET" || !r.url.startsWith(`${base}/`),
      ),
    });
    console.log(JSON.stringify(results.at(-1)));
  } finally {
    clearInterval(timer);
    await browser.close();
    await server.close();
  }
}
await writeFile(
  path.resolve("validation/resource-measurements.json"),
  JSON.stringify(
    {
      scope:
        "Fresh Chrome per scenario; sampled summed process-tree RSS may double-count shared pages and miss between-sample peaks. Not full 1080p/4K video or phone acceptance.",
      results,
    },
    null,
    2,
  ) + "\n",
);
