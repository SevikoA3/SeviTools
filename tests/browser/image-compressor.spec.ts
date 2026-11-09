import { execFileSync } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

function fixture(width = 640, height = 400) {
  return execFileSync(
    "python3",
    [
      "-c",
      "from PIL import Image; import random,sys; w,h=map(int,sys.argv[1:]); r=random.Random(42); im=Image.frombytes('RGB',(w,h),r.randbytes(w*h*3)); im.save(sys.stdout.buffer,format='PNG')",
      String(width),
      String(height),
    ],
    { maxBuffer: 64 * 1024 * 1024 },
  );
}

async function open(page: Page, width = 640, height = 400) {
  await page.goto("/#compress");
  await page.locator('input[type="file"]').setInputFiles({
    name: "texture.png",
    mimeType: "image/png",
    buffer: fixture(width, height),
  });
  await expect(
    page.getByLabel("Compression format", { exact: true }),
  ).toBeEnabled();
}

async function prepare(page: Page) {
  await page
    .getByRole("button", { name: "Estimate size", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Download compressed image",
      exact: true,
    }),
  ).toBeEnabled();
}

test("compressor estimates actual encoded bytes and downloads the same resized image locally", async ({
  page,
}) => {
  const external: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).origin !== "http://127.0.0.1:4174")
      external.push(r.url());
  });
  await open(page);
  await expect(
    page.getByRole("heading", { name: "Image compressor", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Crop aspect ratio", { exact: true }),
  ).toHaveCount(0);
  await page
    .getByLabel("Compression format", { exact: true })
    .selectOption("image/jpeg");
  await page.getByLabel("Compression width (px)", { exact: true }).fill("320");
  await page
    .getByLabel("Compression width (px)", { exact: true })
    .press("Enter");
  await prepare(page);
  const bytes = Number(
    await page
      .getByLabel("Encoded size in bytes", { exact: true })
      .textContent(),
  );
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download compressed image", exact: true })
    .click();
  const file = await (await download).path();
  expect((await stat(file!)).size).toBe(bytes);
  const info = JSON.parse(
    execFileSync("python3", [
      "-c",
      "from PIL import Image; import json,sys; im=Image.open(sys.argv[1]); print(json.dumps([im.format,*im.size]))",
      file!,
    ]).toString(),
  );
  expect(info).toEqual(["JPEG", 320, 200]);
  expect(bytes).toBeLessThan(640 * 400 * 3);
  await page.getByLabel("Compression width (px)", { exact: true }).fill("300");
  await page
    .getByLabel("Compression width (px)", { exact: true })
    .press("Enter");
  await expect(
    page.getByRole("button", {
      name: "Download compressed image",
      exact: true,
    }),
  ).toBeDisabled();
  await expect(page.locator(".editor-status")).toContainText(
    "Settings changed",
  );
  expect(external).toEqual([]);
});

for (const format of ["image/jpeg", "image/webp"]) {
  test(`target size uses real ${format} bytes without silently resizing`, async ({
    page,
  }) => {
    await open(page);
    await page
      .getByLabel("Compression format", { exact: true })
      .selectOption(format);
    await page
      .getByLabel("Compression mode", { exact: true })
      .selectOption("target");
    const targetKiB = format === "image/webp" ? "100" : "50";
    await page.getByLabel("Target size (KiB)", { exact: true }).fill(targetKiB);
    await page.getByLabel("Target size (KiB)", { exact: true }).press("Enter");
    await prepare(page);
    const bytes = Number(
      await page
        .getByLabel("Encoded size in bytes", { exact: true })
        .textContent(),
    );
    expect(bytes).toBeLessThanOrEqual(Number(targetKiB) * 1024);
    await expect(
      page.getByRole("status").filter({ hasText: "Target met" }),
    ).toBeVisible();
    const download = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Download compressed image", exact: true })
      .click();
    const file = await (await download).path();
    const data = await readFile(file!);
    expect(data.length).toBe(bytes);
    const info = JSON.parse(
      execFileSync("python3", [
        "-c",
        "from PIL import Image; import json,sys; im=Image.open(sys.argv[1]); print(json.dumps([im.format,*im.size]))",
        file!,
      ]).toString(),
    );
    expect(info).toEqual([format === "image/jpeg" ? "JPEG" : "WEBP", 640, 400]);
  });
}

test("an impossible PNG target stays PNG and reports the size rather than claiming success", async ({
  page,
}) => {
  await open(page);
  await page
    .getByLabel("Compression mode", { exact: true })
    .selectOption("target");
  await page.getByLabel("Target size (KiB)", { exact: true }).fill("1");
  await page.getByLabel("Target size (KiB)", { exact: true }).press("Enter");
  await prepare(page);
  expect(
    Number(
      await page
        .getByLabel("Encoded size in bytes", { exact: true })
        .textContent(),
    ),
  ).toBeGreaterThan(1024);
  await expect(
    page.getByRole("status").filter({ hasText: "Target not met" }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download compressed image", exact: true })
    .click();
  expect((await download).suggestedFilename()).toMatch(/\.png$/);
});

test("replacement invalidates results and malformed input leaves the previous image usable", async ({
  page,
}) => {
  await open(page);
  await prepare(page);
  await page.locator('input[type="file"]').setInputFiles({
    name: "bad.png",
    mimeType: "image/png",
    buffer: Buffer.from("not an image"),
  });
  await expect(
    page.getByRole("status").filter({ hasText: /could not|cannot|failed/i }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Download compressed image",
      exact: true,
    }),
  ).toBeEnabled();
  await page.locator('input[type="file"]').setInputFiles({
    name: "new.png",
    mimeType: "image/png",
    buffer: fixture(200, 100),
  });
  await expect(
    page.getByLabel("Compression width (px)", { exact: true }),
  ).toHaveValue("200");
  await expect(
    page.getByRole("button", {
      name: "Download compressed image",
      exact: true,
    }),
  ).toBeDisabled();
  await prepare(page);
});

test("worker startup failure unlocks controls and can be retried", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    let fail = true;
    window.Worker = class extends NativeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        if (fail && String(url).includes("image-compression.worker")) {
          fail = false;
          throw new Error("Worker blocked for recovery test.");
        }
        super(url, options);
      }
    };
  });
  await open(page);
  await page
    .getByRole("button", { name: "Estimate size", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Worker blocked");
  await expect(
    page.getByRole("button", { name: "Estimate size", exact: true }),
  ).toBeEnabled();
  await prepare(page);
});

test("cancelling real compression allows another estimate", async ({
  page,
}) => {
  await open(page, 2000, 2000);
  await page
    .getByLabel("Compression format", { exact: true })
    .selectOption("image/webp");
  await page
    .getByLabel("Compression mode", { exact: true })
    .selectOption("target");
  await page
    .getByRole("button", { name: "Estimate size", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Cancel compression", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("cancelled");
  await expect(
    page.getByRole("button", {
      name: "Download compressed image",
      exact: true,
    }),
  ).toBeDisabled();
  await page
    .getByLabel("Compression format", { exact: true })
    .selectOption("image/png");
  await prepare(page);
});

test("a completed compressor result stays protected when leaving or unloading", async ({
  page,
}) => {
  await open(page);
  await prepare(page);
  expect(
    await page.evaluate(
      () =>
        !window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
    ),
  ).toBe(true);
  let confirmations = 0;
  page.on("dialog", async (dialog) => {
    confirmations++;
    await dialog.dismiss();
  });
  await page
    .getByRole("button", { name: "Back to tools", exact: true })
    .click();
  await expect(page).toHaveURL(/#compress$/);
  expect(confirmations).toBe(1);
  await expect(
    page.getByRole("button", {
      name: "Download compressed image",
      exact: true,
    }),
  ).toBeEnabled();
});
