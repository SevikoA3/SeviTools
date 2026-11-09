import { test, expect, type Page } from "@playwright/test";
import path from "node:path";
import { statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

async function controlled(page: Page) {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true);
}

async function jobs(page: Page) {
  return page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const names: string[] = [];
    for await (const [name] of (root as any).entries())
      if (name.startsWith("sevitools-job-")) names.push(name);
    return names.sort();
  });
}

test("startup removes only abandoned old export files, not another tab's locked job or recent handoff", async ({
  page,
}) => {
  await controlled(page);
  const names = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const stale = `sevitools-job-${crypto.randomUUID()}`,
      active = `sevitools-job-${crypto.randomUUID()}`,
      recent = `sevitools-job-${crypto.randomUUID()}`;
    for (const name of [stale, active, recent, "user-data.txt"]) {
      const writable = await (
        await root.getFileHandle(name, { create: true })
      ).createWritable();
      await writable.write("keep-or-clean");
      await writable.close();
    }
    await new Promise<void>((ready) => {
      void navigator.locks.request(active, async () => {
        (window as any).releaseJob = null;
        await new Promise<void>((release) => {
          (window as any).releaseJob = release;
          ready();
        });
      });
    });
    return { stale, active, recent };
  });
  // Move only the cleanup tab's clock forward. Real OPFS timestamps stay unchanged.
  const cleaner = await page.context().newPage();
  await cleaner.addInitScript(() => {
    const now = Date.now;
    Date.now = () => now() + 2 * 60 * 60 * 1000;
  });
  const ordinary = await page.context().newPage();
  await ordinary.goto("/");
  expect(await jobs(ordinary)).toEqual(
    [names.stale, names.active, names.recent].sort(),
  );
  await cleaner.goto("/");
  await expect.poll(() => jobs(cleaner)).toEqual([names.active].sort());
  expect(
    await cleaner.evaluate(
      async () =>
        (
          await (
            await navigator.storage.getDirectory()
          ).getFileHandle("user-data.txt")
        ).kind,
    ),
  ).toBe("file");
  await page.evaluate(() => (window as any).releaseJob());
  await cleaner.reload();
  await expect.poll(() => jobs(cleaner)).toEqual([]);
});

test("180-second WAV exports at the timeline limit and cleans the OPFS file", async ({
  page,
}) => {
  await controlled(page);
  await page.goto("/#audio");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
  await expect(
    page.getByRole("button", { name: "audio: voice.wav", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const start = page.getByLabel("Timeline start (s)", { exact: true });
  await start.fill("174");
  await start.blur();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const file = await downloading,
    output = path.resolve("tests/fixtures/large-mix.wav");
  await file.saveAs(output);
  expect(statSync(output).size).toBeGreaterThan(34_560_000);
  const meta = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration:stream=sample_rate,channels",
        "-of",
        "json",
        output,
      ],
      { encoding: "utf8" },
    ),
  );
  expect(Number(meta.format.duration)).toBe(180);
  expect(meta.streams[0]).toMatchObject({ sample_rate: "48000", channels: 2 });
  await expect.poll(() => jobs(page)).toEqual([]);
});

test("cancelling a streamed download removes the temporary file", async ({
  page,
}) => {
  await controlled(page);
  const name = await page.evaluate(async () => {
    const name = `sevitools-job-${crypto.randomUUID()}`,
      root = await navigator.storage.getDirectory();
    const writable = await (
      await root.getFileHandle(name, { create: true })
    ).createWritable();
    await writable.truncate(64 * 1024 * 1024);
    await writable.close();
    return name;
  });
  await page.evaluate(async (name) => {
    const response = await fetch(`./__sevitools_export/${name}?name=test.wav`);
    const reader = response.body!.getReader();
    await reader.read();
    await reader.cancel();
  }, name);
  await expect.poll(() => jobs(page)).toEqual([]);
});

test("64 MiB OPFS stream downloads exact bytes without retaining the file", async ({
  page,
}) => {
  await controlled(page);
  const name = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory(),
      name = `sevitools-job-${crypto.randomUUID()}`;
    const writable = await (
      await root.getFileHandle(name, { create: true })
    ).createWritable();
    const block = new Uint8Array(1024 * 1024);
    for (let i = 0; i < block.length; i++) block[i] = i % 251;
    for (let i = 0; i < 64; i++) await writable.write(block);
    await writable.close();
    return name;
  });
  const downloading = page.waitForEvent("download");
  await page.evaluate((name) => {
    const a = document.createElement("a");
    a.href = `./__sevitools_export/${name}?name=stream.bin`;
    a.click();
  }, name);
  const output = path.resolve("tests/fixtures/stream64.bin");
  await (await downloading).saveAs(output);
  const expected = createHash("sha256"),
    block = Buffer.alloc(1024 * 1024);
  for (let i = 0; i < block.length; i++) block[i] = i % 251;
  for (let i = 0; i < 64; i++) expected.update(block);
  expect(statSync(output).size).toBe(64 * 1024 * 1024);
  expect(createHash("sha256").update(readFileSync(output)).digest("hex")).toBe(
    expected.digest("hex"),
  );
  await expect.poll(() => jobs(page)).toEqual([]);
});
