import { test, expect } from "@playwright/test";
import path from "node:path";
import { execFileSync } from "node:child_process";

async function number(
  page: import("@playwright/test").Page,
  label: string,
  value: string,
) {
  const input = page.getByLabel(label, { exact: true });
  await input.fill(value);
  await input.blur();
}

test("audio has no visual export controls before or after import", async ({
  page,
}) => {
  await page.goto("/#audio");
  await expect(
    page.getByRole("button", { name: "Play", exact: true }),
  ).toBeDisabled();
  for (const loaded of [false, true]) {
    if (loaded) {
      await page
        .locator("input[type=file]")
        .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
      await expect(page.locator(".timeline-clip")).toHaveCount(1);
    }
    await page.getByRole("radio", { name: "Export", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Output canvas", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByLabel("Output width (px)", { exact: true }),
    ).toHaveCount(0);
    await expect(page.getByLabel("Background", { exact: true })).toHaveCount(0);
    await expect(page.locator(".inspector")).not.toContainText("30 fps");
    await expect(page.locator(".inspector")).not.toContainText(
      "copied without re-encoding",
    );
    await expect(
      page.getByRole("region", { name: "Editor keyboard shortcuts" }),
    ).not.toContainText("resize handle");
    await expect(
      page.locator(".preview-panel > .panel-head"),
    ).not.toContainText("px");
    await expect(
      page.getByLabel("Export format", { exact: true }),
    ).toBeVisible();
    await page.getByRole("radio", { name: "Edit", exact: true }).click();
  }
  await expect(
    page.getByRole("slider", { name: "Selection start", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Apply selection", exact: true }),
  ).toBeVisible();
});

test("unsupported audio output does not promise an unavailable source-copy path", async ({
  page,
}) => {
  const source = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:duration=1",
    "-f",
    "mp3",
    "pipe:1",
  ]);
  await page.goto("/#audio");
  await page.locator("input[type=file]").setInputFiles({
    name: "tone.mp3",
    mimeType: "audio/mpeg",
    buffer: source,
  });
  await expect(page.locator(".timeline-clip")).toHaveCount(1);
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await expect(page.locator(".editor-status")).toContainText(
    "saved in this browser",
  );
  await page.reload();
  await page
    .getByRole("button", { name: "Restore project", exact: true })
    .click();
  await page.getByRole("radio", { name: "Export", exact: true }).click();
  await expect(page.locator(".inspector")).not.toContainText(
    "Unedited media can be copied",
  );
});

test("audio selection keeps a source interval, exports its samples, and supports undo and middle deletion", async ({
  page,
}) => {
  await page.goto("/#audio");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
  await expect(page.locator(".timeline-clip")).toHaveCount(1);
  await number(page, "Selection start (s)", "1");
  await number(page, "Selection end (s)", "3");
  await page
    .getByRole("button", { name: "Apply selection", exact: true })
    .click();
  await expect(page.getByLabel("Source in (s)", { exact: true })).toHaveValue(
    "1",
  );
  await expect(page.getByLabel("Source out (s)", { exact: true })).toHaveValue(
    "3",
  );
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const file = path.resolve("tests/fixtures/audio-selection.wav");
  await (await pending).saveAs(file);
  const result = JSON.parse(
    execFileSync(
      "python3",
      [
        "-c",
        `
import json, wave, numpy as np
with wave.open("tests/fixtures/voice.wav") as f:
    rate = f.getframerate()
    samples = np.frombuffer(f.readframes(f.getnframes()), dtype="<i2").reshape(-1, f.getnchannels())
with wave.open("tests/fixtures/audio-selection.wav") as f:
    actual = np.frombuffer(f.readframes(f.getnframes()), dtype="<i2").reshape(-1, f.getnchannels())
    duration = len(actual) / f.getframerate()
expected = samples[rate:rate*3]
if expected.shape[1] == 1: expected = np.repeat(expected, 2, axis=1)
print(json.dumps({"duration": duration, "error": int(np.max(np.abs(actual.astype(np.int32)-expected.astype(np.int32))))}))
`,
      ],
      { encoding: "utf8" },
    ),
  );
  expect(result.duration).toBe(2);
  expect(result.error).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByLabel("Source in (s)", { exact: true })).toHaveValue(
    "0",
  );
  await number(page, "Selection start (s)", "1");
  await number(page, "Selection end (s)", "3");
  await page
    .getByRole("radio", { name: "Delete selection", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Apply selection", exact: true })
    .click();
  await expect(page.locator(".timeline-clip")).toHaveCount(2);
  const deleted = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  await (
    await deleted
  ).saveAs(path.resolve("tests/fixtures/audio-deleted.wav"));
  const deletion = JSON.parse(
    execFileSync(
      "python3",
      [
        "-c",
        `
import json, wave, numpy as np
with wave.open("tests/fixtures/voice.wav") as f:
    rate = f.getframerate()
    samples = np.frombuffer(f.readframes(f.getnframes()), dtype="<i2").reshape(-1, f.getnchannels())
with wave.open("tests/fixtures/audio-deleted.wav") as f:
    actual = np.frombuffer(f.readframes(f.getnframes()), dtype="<i2").reshape(-1, f.getnchannels())
    duration = len(actual) / f.getframerate()
expected = np.concatenate([samples[:rate], samples[3*rate:]])
if expected.shape[1] == 1: expected = np.repeat(expected, 2, axis=1)
print(json.dumps({"duration": duration, "error": int(np.max(np.abs(actual.astype(np.int32)-expected.astype(np.int32))))}))
`,
      ],
      { encoding: "utf8" },
    ),
  );
  expect(deletion.duration).toBe(4);
  expect(deletion.error).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".timeline-clip")).toHaveCount(1);
});

test("audio range drag is touch operable, remains editable after cancellation, and fits themes and reduced motion", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const page = await context.newPage();
  const source = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "aevalsrc=0.7*sin(2*PI*440*t)*sin(PI*t)^8:s=48000:d=9",
    "-c:a",
    "pcm_s16le",
    "-f",
    "wav",
    "pipe:1",
  ]);
  await page.goto("http://127.0.0.1:4174/#audio");
  await page.locator("input[type=file]").setInputFiles({
    name: "local-audio.wav",
    mimeType: "audio/wav",
    buffer: source,
  });
  const start = page.getByRole("slider", {
    name: "Selection start",
    exact: true,
  });
  const client = await context.newCDPSession(page);
  const drag = async (cancel: boolean) => {
    const box = (await start.boundingBox())!;
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x + 35, y }],
    });
    await client.send("Input.dispatchTouchEvent", {
      type: cancel ? "touchCancel" : "touchEnd",
      touchPoints: [],
    });
  };
  await expect(start).toBeVisible();
  await drag(false);
  expect(Number(await start.getAttribute("aria-valuenow"))).toBeGreaterThan(0);
  const before = await start.getAttribute("aria-valuenow");
  await drag(true);
  await expect(start).toHaveAttribute("aria-valuenow", before!);
  await number(page, "Selection start (s)", "2.5");
  await number(page, "Selection end (s)", "6.5");
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const dark of [false, true]) {
      await page.evaluate(
        (value) => document.documentElement.classList.toggle("dark", value),
        dark,
      );
      await page.locator(".inspector-scroll").evaluate((element) => {
        element.scrollTop = 0;
      });
      await page.evaluate(() => window.scrollTo(0, 0));
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: path.resolve(
          `validation/audio-range-${width}-${dark ? "dark" : "light"}.png`,
        ),
        fullPage: true,
      });
      const apply = page.getByRole("button", {
        name: "Apply selection",
        exact: true,
      });
      await apply.focus();
      const action = (await apply.boundingBox())!,
        inspector = (await page.locator(".inspector").boundingBox())!;
      expect(action.y).toBeGreaterThanOrEqual(inspector.y);
      expect(action.y + action.height).toBeLessThanOrEqual(
        inspector.y + inspector.height,
      );
      const goTo = page.getByRole("button", {
        name: "Go to selection start",
        exact: true,
      });
      await goTo.click();
      await expect(
        page.getByLabel("Playhead (HH:MM:SS)", { exact: true }),
      ).toHaveValue("00:00:02.500");
      await page.getByLabel("Volume", { exact: true }).focus();
      await page.keyboard.press("Home");
      await expect(page.getByLabel("Volume", { exact: true })).toHaveValue("0");
    }
  }
  await context.close();
});

test("whole-range deletion can be undone and edited again", async ({
  page,
}) => {
  await page.goto("/#audio");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
  await expect(page.locator(".timeline-clip")).toHaveCount(1);
  await page
    .getByRole("radio", { name: "Delete selection", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Apply selection", exact: true })
    .click();
  await expect(page.locator(".timeline-clip")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".timeline-clip")).toHaveCount(1);
  await expect(
    page.getByRole("slider", { name: "Selection start", exact: true }),
  ).toBeVisible();
  await number(page, "Selection start (s)", "1");
});

test("audio range handles support keyboard, pointer cancellation, and narrow layouts", async ({
  page,
}) => {
  await page.goto("/#audio");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
  const start = page.getByRole("slider", {
    name: "Selection start",
    exact: true,
  });
  await start.focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByLabel("Selection start (s)", { exact: true }),
  ).toHaveValue("0.01");
  await page.keyboard.press("Home");
  await expect(
    page.getByLabel("Selection start (s)", { exact: true }),
  ).toHaveValue("0");
  const box = (await start.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2, {
    steps: 4,
  });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(
    page.getByLabel("Selection start (s)", { exact: true }),
  ).toHaveValue("0");
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await start.scrollIntoViewIfNeeded();
    await expect(start).toBeVisible();
    expect((await start.boundingBox())!.width).toBeGreaterThanOrEqual(44);
    const stage = (await page.locator(".preview-stage").boundingBox())!;
    for (const element of [
      page.locator(".audio-waveform"),
      page.locator(".audio-selection-summary"),
    ]) {
      const box = (await element.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(stage.y);
      expect(box.y + box.height).toBeLessThanOrEqual(stage.y + stage.height);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: path.resolve(`validation/audio-workspace-${width}.png`),
      fullPage: true,
    });
  }
});

test("both narrow-selection drag targets remain individually reachable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/#audio");
  await page
    .locator("input[type=file]")
    .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
  await number(page, "Selection start (s)", "2");
  await number(page, "Selection end (s)", "2.01");
  for (const edge of ["start", "end"]) {
    const slider = page.getByRole("slider", {
      name: `Selection ${edge}`,
      exact: true,
    });
    await slider.scrollIntoViewIfNeeded();
    expect(
      await slider.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return (
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) ===
            el ||
          el.contains(
            document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
          )
        );
      }),
    ).toBe(true);
  }
});
