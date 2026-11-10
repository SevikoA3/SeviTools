import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";

const source = () =>
  execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "nullsrc=s=320x180:r=30:d=8,geq=r='mod(N*7,220)+16':g='mod(N*13,220)+16':b='mod(N*17,220)+16',scale=1920:1080:out_color_matrix=bt709,format=yuv420p",
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-crf",
      "18",
      "-g",
      "120",
      "-colorspace",
      "bt709",
      "-color_primaries",
      "bt709",
      "-color_trc",
      "bt709",
      "-movflags",
      "frag_keyframe+empty_moov",
      "-f",
      "mp4",
      "pipe:1",
    ],
    { maxBuffer: 32 * 1024 * 1024 },
  );

const decoded = new WeakMap<Buffer, Buffer>();
async function expectFrame(page: Page, buffer: Buffer, seconds: number) {
  let frames = decoded.get(buffer);
  if (!frames) {
    frames = execFileSync(
      "ffmpeg",
      [
        "-v",
        "error",
        "-i",
        "pipe:0",
        "-vf",
        "scale=1:1",
        "-pix_fmt",
        "rgb24",
        "-f",
        "rawvideo",
        "pipe:1",
      ],
      { input: buffer },
    );
    decoded.set(buffer, frames);
  }
  const pixel = [
    ...frames.subarray(
      Math.round(seconds * 30) * 3,
      Math.round(seconds * 30) * 3 + 3,
    ),
  ];
  await expect
    .poll(async () => {
      const actual = await page
        .locator(".canvas-frame canvas")
        .evaluate((element) =>
          [
            ...(element as HTMLCanvasElement)
              .getContext("2d")!
              .getImageData(10, 10, 1, 1).data,
          ].slice(0, 3),
        );
      return Math.max(
        ...actual.map((value, index) => Math.abs(value - pixel[index])),
      );
    })
    .toBeLessThanOrEqual(8);
}

test("dragging the playhead off center does not jump before pointer movement", async ({
  page,
}) => {
  await page.goto("/#video");
  await page.locator("input[type=file]").setInputFiles({
    name: "scrub.mp4",
    mimeType: "video/mp4",
    buffer: source(),
  });
  await expect(page.locator(".timeline-clip")).toHaveCount(1);
  const input = page.getByLabel("Playhead (HH:MM:SS)", { exact: true });
  await input.fill("3");
  await input.blur();
  const handle = page.getByRole("slider", {
    name: "Timeline playhead",
    exact: true,
  });
  const box = (await handle.boundingBox())!;
  const before = Number(await handle.getAttribute("aria-valuenow"));
  await page.mouse.move(box.x + box.width - 3, box.y + 5);
  await page.mouse.down();
  expect(Number(await handle.getAttribute("aria-valuenow"))).toBeCloseTo(
    before,
    3,
  );
  await page.mouse.move(box.x + box.width - 3 + 36, box.y + 5);
  expect(Number(await handle.getAttribute("aria-valuenow"))).toBeCloseTo(
    before + 1,
    3,
  );
  await page.mouse.up();
});

test("1080p preview keeps updating during continuous forward and backward ruler scrubbing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#video");
  await page.locator("input[type=file]").setInputFiles({
    name: "scrub.mp4",
    mimeType: "video/mp4",
    buffer: source(),
  });
  await expect(page.locator(".timeline-clip")).toHaveCount(1);
  const canvas = page.locator(".canvas-frame canvas");
  await expect
    .poll(() =>
      canvas.evaluate(
        (element) =>
          (element as HTMLCanvasElement)
            .getContext("2d")!
            .getImageData(10, 10, 1, 1).data[3],
      ),
    )
    .toBe(255);
  const ruler = (await page.locator(".timeline-ruler").boundingBox())!;
  await page.mouse.move(ruler.x + 18, ruler.y + 10);
  await page.mouse.down();
  const counts: number[] = [];
  for (const backward of [false, true]) {
    const changes = await page.evaluate(
      async ({ x, y, backward }) => {
        const ruler = document.querySelector<HTMLElement>(".timeline-ruler")!;
        const canvas = document.querySelector<HTMLCanvasElement>(
          ".canvas-frame canvas",
        )!;
        const context = canvas.getContext("2d")!;
        const hashes = new Set<string>();
        const start = performance.now();
        await new Promise<void>((resolve) => {
          const tick = () => {
            const elapsed = performance.now() - start;
            const progress = Math.min(1, elapsed / 1500);
            const seconds = backward ? 6.5 - progress * 6 : 0.5 + progress * 6;
            ruler.dispatchEvent(
              new PointerEvent("pointermove", {
                bubbles: true,
                pointerId: 1,
                clientX: x + seconds * 36,
                clientY: y,
                buttons: 1,
              }),
            );
            hashes.add([...context.getImageData(10, 10, 1, 1).data].join(","));
            if (progress < 1) requestAnimationFrame(tick);
            else resolve();
          };
          requestAnimationFrame(tick);
        });
        return hashes.size;
      },
      { x: ruler.x, y: ruler.y + 10, backward },
    );
    counts.push(changes);
  }
  await page.mouse.up();
  console.log(`scrub changed frames ${JSON.stringify(counts)}`);
  for (const count of counts) expect(count).toBeGreaterThan(8);
});

test("real playhead drag pauses playback, preserves grab offset at zoom/scroll, and settles on exact pixels", async ({
  page,
}) => {
  const buffer = source();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/#video");
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "scrub.mp4", mimeType: "video/mp4", buffer });
  await expect(page.locator(".timeline-clip")).toHaveCount(1);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
  const ruler = (await page.locator(".timeline-ruler").boundingBox())!;
  await page.mouse.click(ruler.x + 72, ruler.y + 10);
  await expect(
    page.getByRole("button", { name: "Play", exact: true }),
  ).toBeVisible();
  await expectFrame(page, buffer, 2);
  for (let i = 0; i < 2; i++)
    await page
      .getByRole("button", { name: "Zoom in timeline", exact: true })
      .click();
  await page.locator(".timeline-scroll").evaluate((element) => {
    element.scrollLeft = 100;
  });
  const handle = page.getByRole("slider", {
    name: "Timeline playhead",
    exact: true,
  });
  const box = (await handle.boundingBox())!;
  const x = box.x + box.width - 3;
  await page.mouse.move(x, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(x + 4 * 81, box.y + 10, { steps: 10 });
  await expectFrame(page, buffer, 6);
  await page.mouse.move(x + 81, box.y + 10, { steps: 10 });
  await page.mouse.up();
  await expect(handle).toHaveAttribute("aria-valuenow", "3");
  await expectFrame(page, buffer, 3);
  await handle.focus();
  await page.keyboard.press("End");
  await expect
    .poll(() =>
      page
        .locator(".canvas-frame canvas")
        .evaluate((element) =>
          [
            ...(element as HTMLCanvasElement)
              .getContext("2d")!
              .getImageData(10, 10, 1, 1).data,
          ].join(","),
        ),
    )
    .toBe("0,0,0,0");
  await page.keyboard.press("Home");
  await expectFrame(page, buffer, 0);
});

test("native touch seeks forward and backward to matching video frames", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    const buffer = source();
    await page.goto("http://127.0.0.1:4174/#video");
    await page
      .locator("input[type=file]")
      .setInputFiles({ name: "scrub.mp4", mimeType: "video/mp4", buffer });
    await expect(page.locator(".timeline-clip")).toHaveCount(1);
    const ruler = (await page.locator(".timeline-ruler").boundingBox())!;
    const session = await context.newCDPSession(page);
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: ruler.x + 36, y: ruler.y + 10 }],
    });
    for (const seconds of [2, 3, 4, 3, 2, 1]) {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: ruler.x + seconds * 36, y: ruler.y + 10 }],
      });
      await expectFrame(page, buffer, seconds);
    }
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expectFrame(page, buffer, 1);
  } finally {
    await context.close();
  }
});
