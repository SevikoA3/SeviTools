import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";

async function dropAt(
  page: Page,
  kind: "audio" | "video",
  track: number,
  time: number,
  files: { name: string; type: string; bytes: number[] }[],
) {
  const lane = page.locator(
    `.timeline-row[data-track-kind="${kind}"][data-track-number="${track}"] .track-lane`,
  );
  await lane.scrollIntoViewIfNeeded();
  const zoom = await page.locator(".timeline-zoom").textContent();
  const pixelsPerSecond = (Number(zoom!.replace("%", "")) / 100) * 36;
  const origin = (await page.locator(".timeline-ruler").boundingBox())!;
  const bounds = (await lane.boundingBox())!;
  const data = await page.evaluateHandle((files) => {
    const transfer = new DataTransfer();
    for (const file of files)
      transfer.items.add(
        new File([new Uint8Array(file.bytes)], file.name, { type: file.type }),
      );
    return transfer;
  }, files);
  const event = {
    dataTransfer: data,
    clientX: origin.x + time * pixelsPerSecond,
    clientY: bounds.y + 30,
  };
  await lane.dispatchEvent("dragover", event);
  await lane.dispatchEvent("drop", event);
  await data.dispose();
}
async function fixture(name: string, type: string) {
  return {
    name,
    type,
    bytes: [...(await readFile(path.resolve("tests/fixtures", name)))],
  };
}

test("audio dropped onto an empty timeline starts at the drop time, exports that offset, and supports undo", async ({
  page,
}) => {
  await page.goto("/#audio");
  const tone = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:sample_rate=48000:duration=1",
    "-c:a",
    "pcm_s16le",
    "-f",
    "wav",
    "pipe:1",
  ]);
  await dropAt(page, "audio", 1, 5, [
    { name: "drop-tone.wav", type: "audio/wav", bytes: [...tone] },
  ]);
  await expect(page.locator(".timeline-clip")).toHaveCount(1);
  await expect(
    page.getByLabel("Timeline start (s)", { exact: true }),
  ).toHaveValue("5");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const file = await (await download).path();
  const samples = JSON.parse(
    execFileSync("python3", [
      "-c",
      "import wave,struct,json,sys; w=wave.open(sys.argv[1]); a=struct.unpack('<'+'h'*(w.getnframes()*w.getnchannels()), w.readframes(w.getnframes())); n=5*w.getframerate()*w.getnchannels(); print(json.dumps([w.getnframes(),max(map(abs,a[:n])),max(map(abs,a[n:]))]))",
      file!,
    ]).toString(),
  );
  expect(samples[0]).toBe(288000);
  expect(samples[1]).toBe(0);
  expect(samples[2]).toBeGreaterThan(1000);
  await page.getByLabel("Undo", { exact: true }).click();
  await expect(page.locator(".timeline-clip")).toHaveCount(0);
  await page.getByLabel("Redo", { exact: true }).click();
  await expect(page.locator(".timeline-clip")).toHaveCount(1);
  // Redo restores selection, so trim targets cover this short clip's center.
  // Exercise the keyboard selection alternative without bypassing hit testing.
  await page
    .getByRole("button", { name: "audio: drop-tone.wav", exact: true })
    .press("Enter");
  await expect(
    page.getByLabel("Timeline start (s)", { exact: true }),
  ).toHaveValue("5");
});

test("video drop uses the selected track/time and retains linked source audio", async ({
  page,
}) => {
  await page.goto("/#video");
  await page
    .getByRole("button", { name: "Add video track", exact: true })
    .click();
  await dropAt(page, "video", 2, 3, [await fixture("video.mp4", "video/mp4")]);
  await expect(page.locator(".timeline-clip")).toHaveCount(2);
  await expect(
    page.locator('.timeline-clip[data-kind="video"]'),
  ).toHaveAttribute("data-track", "2");
  await expect(
    page.locator('.timeline-clip[data-kind="audio"]'),
  ).toHaveAttribute("data-track", "2");
  await expect(
    page.getByLabel("Timeline start (s)", { exact: true }),
  ).toHaveValue("3");
  await page.getByLabel("Timeline start (s)", { exact: true }).fill("4");
  await page.getByLabel("Timeline start (s)", { exact: true }).blur();
  await page.locator('.timeline-clip[data-kind="audio"]').click();
  await expect(
    page.getByLabel("Timeline start (s)", { exact: true }),
  ).toHaveValue("4");
});

test("multiple timeline drops remain on their target track after horizontal scrolling and zoom", async ({
  page,
}) => {
  await page.goto("/#audio");
  await page
    .locator('input[type="file"]')
    .setInputFiles(path.resolve("tests/fixtures/voice.wav"));
  await page
    .getByRole("button", { name: "Add audio track", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Zoom in timeline", exact: true })
    .click();
  await page.locator(".timeline-scroll").evaluate((e) => {
    e.scrollLeft = 100;
  });
  const tone = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "sine=sample_rate=48000:duration=1",
    "-c:a",
    "pcm_s16le",
    "-f",
    "wav",
    "pipe:1",
  ]);
  await dropAt(
    page,
    "audio",
    2,
    5,
    ["first.wav", "second.wav"].map((name) => ({
      name,
      type: "audio/wav",
      bytes: [...tone],
    })),
  );
  await expect(page.locator(".timeline-clip")).toHaveCount(3);
  await expect(
    page.getByLabel("Timeline start (s)", { exact: true }),
  ).toHaveValue("6");
  await expect(page.getByLabel("Audio track", { exact: true })).toHaveValue(
    "2",
  );
  await page
    .getByRole("button", { name: "audio: first.wav", exact: true })
    .click();
  await expect(
    page.getByLabel("Timeline start (s)", { exact: true }),
  ).toHaveValue("5");
  await expect(page.getByLabel("Audio track", { exact: true })).toHaveValue(
    "2",
  );
});

test("wrong-track and over-limit drops leave existing clips untouched", async ({
  page,
}) => {
  await page.goto("/#video");
  await page
    .locator('input[type="file"]')
    .setInputFiles(path.resolve("tests/fixtures/video.mp4"));
  await expect(page.locator(".timeline-clip")).toHaveCount(2);
  await dropAt(page, "video", 1, 1, [await fixture("voice.wav", "audio/wav")]);
  await expect(page.locator(".editor-status")).toContainText("an audio track");
  await expect(page.locator(".timeline-clip")).toHaveCount(2);
  await expect(page.locator(".asset-row")).toHaveCount(1);
  await dropAt(page, "video", 1, 179, [
    await fixture("video.mp4", "video/mp4"),
  ]);
  await expect(page.locator(".editor-status")).toContainText(
    "180-second timeline limit",
  );
  await expect(page.locator(".timeline-clip")).toHaveCount(2);
  await expect(page.locator(".asset-row")).toHaveCount(1);
});

test("dropping over an occupied lane adds clips without overwriting and undo removes only the new pair", async ({
  page,
}) => {
  await page.goto("/#video");
  await page
    .locator('input[type="file"]')
    .setInputFiles(path.resolve("tests/fixtures/video.mp4"));
  await expect(page.locator(".timeline-clip")).toHaveCount(2);
  await dropAt(page, "video", 1, 1, [await fixture("video.mp4", "video/mp4")]);
  await expect(page.locator(".timeline-clip")).toHaveCount(4);
  await expect(
    page.locator('.timeline-clip[data-kind="video"][data-track="1"]'),
  ).toHaveCount(2);
  await expect(
    page.getByLabel("Timeline start (s)", { exact: true }),
  ).toHaveValue("1");
  await page.getByLabel("Undo", { exact: true }).click();
  await expect(page.locator(".timeline-clip")).toHaveCount(2);
});

test("drop indicator follows magnet, Alt bypass, and lane leave in both themes", async ({
  page,
}) => {
  await page.goto("/#video");
  const lane = page.locator(
    '.timeline-row[data-track-kind="video"] .track-lane',
  );
  const bounds = (await lane.boundingBox())!;
  const data = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(new File(["pending"], "hover.mp4", { type: "video/mp4" }));
    return data;
  });
  const event = {
    dataTransfer: data,
    clientX: bounds.x + 7,
    clientY: bounds.y + 24,
  };
  await lane.dispatchEvent("dragover", event);
  await expect(page.locator(".timeline-file-drop")).toContainText(
    "0.000 s · V1",
  );
  await lane.dispatchEvent("dragover", { ...event, altKey: true });
  await expect(page.locator(".timeline-file-drop")).toContainText(
    "0.194 s · V1",
  );
  expect(
    await page
      .locator(".timeline-file-drop span")
      .evaluate((label) => label.clientWidth >= label.scrollWidth),
  ).toBe(true);
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (theme) =>
        document.documentElement.classList.toggle("dark", theme === "dark"),
      theme,
    );
    await page.screenshot({
      path: path.resolve(`validation/timeline-file-hover-${theme}.png`),
      fullPage: true,
    });
  }
  await lane.dispatchEvent("dragleave", {
    dataTransfer: data,
    relatedTarget: null,
  });
  await expect(page.locator(".timeline-file-drop")).toHaveCount(0);
  await data.dispose();
});

test("timeline ignores another file drop while its current import is decoding", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const decode = window.createImageBitmap.bind(window);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    Object.assign(window, { releaseImport: release });
    window.createImageBitmap = (async (
      ...args: Parameters<typeof createImageBitmap>
    ) => {
      await gate;
      return decode(...args);
    }) as typeof createImageBitmap;
  });
  await page.goto("/#video");
  const image = await fixture("image.png", "image/png");
  await dropAt(page, "video", 1, 2, [image]);
  await expect(page.locator(".editor-status")).toContainText("Reading file");
  await dropAt(page, "video", 1, 4, [{ ...image, name: "ignored.png" }]);
  await expect(page.locator(".timeline-file-drop")).toHaveCount(0);
  await page.evaluate(() =>
    (window as unknown as { releaseImport: () => void }).releaseImport(),
  );
  await expect(page.locator(".timeline-clip")).toHaveCount(1);
  await expect(page.locator(".asset-row")).toHaveCount(1);
  await expect(
    page.getByLabel("Timeline start (s)", { exact: true }),
  ).toHaveValue("2");
});
