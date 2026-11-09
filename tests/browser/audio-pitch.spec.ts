import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { writeFileSync } from "node:fs";

async function number(page: Page, label: string, value: string) {
  const field = page.getByLabel(label, { exact: true });
  await field.fill(value);
  await field.blur();
}
async function exportWav(page: Page, name: string) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export file", exact: true }).click();
  const file = path.resolve(`validation/${name}.wav`);
  await (await download).saveAs(file);
  return file;
}
function inspect(file: string) {
  return JSON.parse(
    execFileSync(
      "python3",
      [
        "-c",
        "import wave,numpy as np,json,sys; w=wave.open(sys.argv[1]); rate=w.getframerate(); x=np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').reshape(-1,w.getnchannels())[:,0]/32768.; n=len(x); x=x[rate//2:-rate//2]; y=np.abs(np.fft.rfft(x*np.hanning(len(x)))); k=np.argmax(y); a,b,c=np.log(y[k-1:k+2]); print(json.dumps({'seconds':n/rate,'hz':(k+.5*(a-c)/(a-2*b+c))*rate/len(x),'rms':float(np.sqrt(np.mean(x*x)))}))",
        file,
      ],
      { encoding: "utf8" },
    ),
  );
}
test("pitch changes notes, not timing; cents, reset, Undo and local restore survive export", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    (window as any).previewPCM = [];
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer)
        (window as any).previewPCM.push(
          Array.from(this.buffer.getChannelData(0)),
        );
      return start.apply(this, args);
    };
  });
  const source = execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=48000:duration=4",
      "-c:a",
      "pcm_s16le",
      "-f",
      "wav",
      "pipe:1",
    ],
    { maxBuffer: 1024 * 1024 },
  );
  await page.goto("/#audio");
  await page.locator("input[type=file]").setInputFiles({
    name: "pitch-tone.wav",
    mimeType: "audio/wav",
    buffer: source,
  });
  await expect(
    page.getByLabel("Pitch (semitones)", { exact: true }),
  ).toHaveValue("0");
  const measurements: unknown[] = [];
  let preview: number[] | undefined;
  for (const [semitones, cents, hz, name] of [
    [12, 0, 880, "pitch-up"],
    [-12, 0, 220, "pitch-down"],
    [0, 50, 452.893, "pitch-cents-up"],
    [0, -50, 427.474, "pitch-cents-down"],
  ] as const) {
    await number(page, "Pitch (semitones)", String(semitones));
    await number(page, "Fine pitch (cents)", String(cents));
    if (semitones === 12) {
      await page.getByRole("button", { name: "Play", exact: true }).click();
      await expect
        .poll(() => page.evaluate(() => (window as any).previewPCM.length))
        .toBeGreaterThan(0);
      await page.getByRole("button", { name: "Pause", exact: true }).click();
      preview = await page.evaluate(() => (window as any).previewPCM.flat());
      const output = execFileSync(
        "python3",
        [
          "-c",
          "import sys,json,numpy as np; x=np.array(json.load(sys.stdin))[24000:]; y=np.abs(np.fft.rfft(x*np.hanning(len(x)))); print(np.argmax(y)*48000/len(x))",
        ],
        { input: JSON.stringify(preview), encoding: "utf8" },
      );
      expect(Number(output)).toBeCloseTo(880, -1);
    }
    const file = await exportWav(page, name);
    const actual = inspect(file);
    if (semitones === 12) {
      const maxError = Number(
        execFileSync(
          "python3",
          [
            "-c",
            "import sys,json,wave,numpy as np; p=np.array(json.load(sys.stdin)); w=wave.open(sys.argv[1]); x=np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').reshape(-1,2)[:,0]/32768.; print(np.max(np.abs(p-x)))",
            file,
          ],
          { input: JSON.stringify(preview), encoding: "utf8" },
        ),
      );
      expect(maxError).toBeLessThanOrEqual(1 / 32768);
    }
    measurements.push({ semitones, cents, expectedHz: hz, ...actual });
    expect(actual.seconds).toBe(4);
    expect(actual.hz).toBeCloseTo(hz, 0);
    expect(actual.rms).toBeGreaterThan(0.04);
  }
  writeFileSync(
    path.resolve("validation/pitch-output.json"),
    JSON.stringify(measurements, null, 2),
  );
  await page.getByRole("button", { name: "Reset pitch", exact: true }).click();
  expect(inspect(await exportWav(page, "pitch-reset")).hz).toBeCloseTo(440, 1);
  await page.getByRole("button", { name: /^Undo/ }).click();
  await expect(
    page.getByLabel("Fine pitch (cents)", { exact: true }),
  ).toHaveValue("-50");
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: /Restore/ }).click();
  await expect(
    page.getByLabel("Fine pitch (cents)", { exact: true }),
  ).toHaveValue("-50");
  expect(inspect(await exportWav(page, "pitch-restored")).hz).toBeCloseTo(
    427.474,
    0,
  );
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const field = page.getByLabel("Pitch (semitones)", { exact: true });
    await field.scrollIntoViewIfNeeded();
    expect((await field.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: path.resolve(`validation/pitch-ui-${width}.png`),
    });
  }
});
