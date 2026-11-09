import { test, expect } from "@playwright/test";
import path from "node:path";
import { writeFileSync } from "node:fs";

// Network-failure tests must not be fulfilled by the offline shell cache.
test.use({ serviceWorkers: "block" });

test("pausing while local pitch starts prevents late audio playback", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const resume = AudioContext.prototype.resume;
    AudioContext.prototype.resume = async function () {
      await new Promise<void>((resolve) => {
        (window as any).releaseAudioResume = resolve;
      });
      return resume.call(this);
    };
    const start = AudioBufferSourceNode.prototype.start;
    (window as any).startedAudio = 0;
    AudioBufferSourceNode.prototype.start = function (...args) {
      (window as any).startedAudio++;
      return start.apply(this, args);
    };
  });
  await page.goto("/#audio");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
  const pitch = page.getByLabel("Pitch (semitones)", { exact: true });
  await pitch.fill("12");
  await pitch.blur();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: /^Undo/ }).click();
  await expect(pitch).toHaveValue("0");
  await expect(
    page.getByRole("button", { name: "Play", exact: true }),
  ).toBeVisible();
  await page.evaluate(async () => {
    (window as any).releaseAudioResume();
    await new Promise(requestAnimationFrame);
  });
  expect(await page.evaluate(() => (window as any).startedAudio)).toBe(0);
});

test.describe("offline pitch processing", () => {
  test.use({ serviceWorkers: "allow" });

  test("pitch preview and export work offline with readable keyboard controls in both themes", async ({
    page,
    context,
  }) => {
    const workers: string[] = [];
    page.on("worker", (worker) => workers.push(worker.url()));
    await page.goto("/#audio");
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
      .toBe(true);
    await context.setOffline(true);
    await page.reload();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page
      .locator("input[type=file]")
      .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
    const pitch = page.getByLabel("Pitch (semitones)", { exact: true });
    await pitch.fill("-7");
    await pitch.press("Enter");
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Pause", exact: true }),
    ).toBeVisible();
    await expect
      .poll(() => workers.some((url) => url.includes("audio-preview.worker")))
      .toBe(true);
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    const download = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Export file", exact: true })
      .click();
    await (await download).saveAs(path.resolve("validation/pitch-offline.wav"));
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
      for (const dark of [false, true]) {
        await page.evaluate(
          (dark) => document.documentElement.classList.toggle("dark", dark),
          dark,
        );
        const reset = page.getByRole("button", {
          name: "Reset pitch",
          exact: true,
        });
        await page.keyboard.press("Tab");
        await reset.focus();
        await reset.scrollIntoViewIfNeeded();
        const state = await reset.evaluate((el) => {
          const c = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          const parent = el
            .closest(".inspector-scroll")!
            .getBoundingClientRect();
          return {
            height: r.height,
            outline: c.outlineStyle,
            visible: r.top >= parent.top && r.bottom <= parent.bottom,
          };
        });
        expect(state.height).toBeGreaterThanOrEqual(44);
        expect(state.outline).not.toBe("none");
        expect(state.visible).toBe(true);
        await page.screenshot({
          path: path.resolve(
            `validation/pitch-focus-${width}-${dark ? "dark" : "light"}.png`,
          ),
        });
      }
    }
  });
});

test("pitch preparation can be cancelled, retried, cached for seek, and invalidated by an edit", async ({
  page,
  context,
}) => {
  const workers: import("@playwright/test").Worker[] = [];
  page.on("worker", (worker) => {
    if (worker.url().includes("audio-preview.worker")) workers.push(worker);
  });
  await page.goto("/#audio");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
  const pitch = page.getByLabel("Pitch (semitones)", { exact: true });
  await pitch.fill("12");
  await pitch.blur();
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await context.route(/audio-preview\.worker-.*\.js$/, async (route) => {
    await held;
    await route.continue().catch(() => {});
  });
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Cancel audio preparation", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".editor-status")).toContainText(
    "Preparing pitch preview locally",
  );
  await page
    .getByRole("button", { name: "Cancel audio preparation", exact: true })
    .click();
  await expect(page.locator(".editor-status")).toContainText(
    "preparation cancelled",
  );
  release();
  await expect(
    page.getByRole("button", { name: "Play", exact: true }),
  ).toBeVisible();
  await context.unrouteAll({ behavior: "wait" });
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  const preparedCount = workers.length;
  await page
    .getByLabel("Playhead (HH:MM:SS)", { exact: true })
    .fill("00:00:02.000");
  await page.getByLabel("Playhead (HH:MM:SS)", { exact: true }).press("Enter");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
  expect(workers.length).toBe(preparedCount);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await pitch.fill("-12");
  await pitch.blur();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
  expect(workers.length).toBe(preparedCount + 1);
});

test("maximum pitched preview prepares locally without blocking the editor", async ({
  page,
}) => {
  test.skip(
    process.env.PITCH_BENCHMARK !== "1",
    "Explicit maximum-resource benchmark",
  );
  test.setTimeout(300000);
  await page.goto("/#audio");
  const source = await page.evaluate(() => {
    const frames = 180 * 48000,
      bytes = new Uint8Array(44 + frames * 4),
      view = new DataView(bytes.buffer);
    const text = (offset: number, value: string) => {
      for (let i = 0; i < value.length; i++)
        view.setUint8(offset + i, value.charCodeAt(i));
    };
    text(0, "RIFF");
    view.setUint32(4, 36 + frames * 4, true);
    text(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 2, true);
    view.setUint32(24, 48000, true);
    view.setUint32(28, 192000, true);
    view.setUint16(32, 4, true);
    view.setUint16(34, 16, true);
    text(36, "data");
    view.setUint32(40, frames * 4, true);
    for (let i = 0; i < frames; i++)
      for (let c = 0; c < 2; c++)
        view.setInt16(
          44 + i * 4 + c * 2,
          Math.round(
            50 * Math.sin((2 * Math.PI * (c ? 660 : 440) * i) / 48000),
          ),
          true,
        );
    (window as any).benchmarkFile = new File([bytes], "maximum.wav", {
      type: "audio/wav",
    });
    return bytes.length;
  });
  expect(source).toBe(34560044);
  await page.locator("input[type=file]").evaluate((el: HTMLInputElement) => {
    const data = new DataTransfer();
    data.items.add((window as any).benchmarkFile);
    el.files = data.files;
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(page.locator(".timeline-clip")).toHaveCount(1);
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await expect(page.locator(".editor-status")).toContainText(
    "saved in this browser",
  );
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open("sevitools-local");
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const tx = db.transaction("projects", "readwrite"),
      store = tx.objectStore("projects");
    const saved: any = await new Promise((resolve, reject) => {
      const r = store.get("last-project");
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const c = saved.project.clips[0];
    saved.project.clips = Array.from({ length: 24 }, (_, i) => ({
      ...c,
      id: crypto.randomUUID(),
      pitchSemitones: i % 2 ? -24 + i : 24 - i,
      pitchCents: i % 2 ? -100 : 100,
    }));
    store.put(saved, "last-project");
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await page
    .getByRole("button", { name: "Restore project", exact: true })
    .click();
  await expect(page.locator(".timeline-clip")).toHaveCount(24);
  await page.evaluate(() => {
    (window as any).ticks = 0;
    (window as any).tickId = setInterval(() => {
      (window as any).ticks++;
    }, 50);
  });
  const begin = Date.now();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Cancel audio preparation", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Pitch (semitones)", { exact: true }).focus();
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible({ timeout: 260000 });
  const elapsed = Date.now() - begin;
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  const ticks = await page.evaluate(() => {
    clearInterval((window as any).tickId);
    return (window as any).ticks;
  });
  expect(ticks).toBeGreaterThan(elapsed / 100);
  writeFileSync(
    path.resolve("validation/pitch-browser-resource.json"),
    JSON.stringify(
      {
        clips: 24,
        seconds: 180,
        channels: 2,
        prepareMs: elapsed,
        mainThreadTimerTicks: ticks,
      },
      null,
      2,
    ),
  );
});

test("failed pitch preparation preserves edits and can be retried", async ({
  page,
  context,
}) => {
  await page.goto("/#audio");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
  const pitch = page.getByLabel("Pitch (semitones)", { exact: true });
  await pitch.fill("7");
  await pitch.blur();
  await context.route(/audio-preview\.worker-.*\.js$/, (route) =>
    route.abort(),
  );
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.locator(".editor-status")).toContainText("could not start");
  await expect(pitch).toHaveValue("7");
  await expect(
    page.getByRole("button", { name: "Play", exact: true }),
  ).toBeEnabled();
  await context.unrouteAll({ behavior: "wait" });
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
});
