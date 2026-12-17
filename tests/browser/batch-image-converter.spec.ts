import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";

function image(name: string, width: number, height: number) {
  return {
    name,
    mimeType: "image/png",
    buffer: execFileSync("python3", [
      "-c",
      "from PIL import Image; import sys; im=Image.new('RGBA',(int(sys.argv[1]),int(sys.argv[2])),(20,180,60,255)); im.save(sys.stdout.buffer,format='PNG')",
      String(width),
      String(height),
    ]),
  };
}

test("batch conversion processes separate files and continues after a corrupt image", async ({
  page,
}) => {
  await page.goto("/#batch-convert");
  await expect(
    page.getByRole("heading", { name: "Batch Image Converter", exact: true }),
  ).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles([
    image("first.png", 32, 20),
    {
      name: "broken.png",
      mimeType: "image/png",
      buffer: Buffer.from("invalid"),
    },
    image("last.png", 21, 11),
  ]);
  await page
    .getByLabel("Batch output format", { exact: true })
    .selectOption("image/webp");
  await page
    .getByRole("button", { name: "Convert pending files", exact: true })
    .click();
  await expect(page.locator(".editor-status")).toContainText("2 ready");
  const first = page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ hasText: "first.png" });
  const broken = page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ hasText: "broken.png" });
  const last = page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ hasText: "last.png" });
  await expect(broken).toContainText("Failed");
  await expect(last).toContainText("Ready");
  for (const [row, width, height] of [
    [first, 32, 20],
    [last, 21, 11],
  ] as const) {
    const download = page.waitForEvent("download");
    await row.getByRole("button", { name: "Download", exact: true }).click();
    const file = await (await download).path();
    const result = JSON.parse(
      execFileSync("python3", [
        "-c",
        "from PIL import Image; import json,sys; im=Image.open(sys.argv[1]); print(json.dumps([im.format,*im.size]))",
        file!,
      ]).toString(),
    );
    expect(result).toEqual(["WEBP", width, height]);
  }
  await broken.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(2);
  await page
    .getByLabel("Batch output format", { exact: true })
    .selectOption("image/png");
  await expect(
    page.getByRole("button", { name: "Download", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Convert pending files", exact: true })
    .click();
  await expect(page.locator(".editor-status")).toContainText("2 ready");
  const queue = page.getByRole("region", { name: "Drop images to add to the queue" });
  await expect(queue.getByRole("heading", { name: "Image queue" })).toBeVisible();
  const picker = page.waitForEvent("filechooser");
  await queue.getByRole("button", { name: "Add images", exact: true }).click();
  await (await picker).setFiles(image("extra.png", 18, 9));
  await expect(page.getByRole("listitem").filter({ hasText: "extra.png" })).toContainText("Pending");
  await expect(first).toContainText("Ready");
});

test("batch page is discoverable through the catalog and uses no editor timeline", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByPlaceholder("Search tools…").fill("batch");
  await page.getByRole("link", { name: /Batch Image Converter/ }).click();
  await expect(page).toHaveURL(/#batch-convert$/);
  await expect(
    page.getByRole("button", { name: "Convert pending files", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Convert pending files", exact: true }),
  ).toHaveAccessibleDescription("Add images to start converting.");
  await expect(page.locator(".timeline")).toHaveCount(0);
});

test("batch cancellation preserves completed files and retries the rest sequentially", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const NativeWorker = window.Worker;
    const counts = { active: 0, peak: 0 };
    Object.assign(window, { batchWorkerCounts: counts });
    window.Worker = class extends NativeWorker {
      counted = true;
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        counts.active++;
        counts.peak = Math.max(counts.peak, counts.active);
      }
      terminate() {
        if (this.counted) {
          counts.active--;
          this.counted = false;
        }
        super.terminate();
      }
    };
  });
  await page.goto("/#batch-convert");
  const large = execFileSync(
    "python3",
    [
      "-c",
      "from PIL import Image; import random,sys; im=Image.frombytes('RGB',(2000,2000),random.Random(42).randbytes(12000000)); im.save(sys.stdout.buffer,format='PNG')",
    ],
    { maxBuffer: 16 * 1024 * 1024 },
  );
  await page
    .locator('input[type="file"]')
    .setInputFiles([
      image("first.png", 32, 20),
      { name: "large.png", mimeType: "image/png", buffer: large },
      image("last.png", 21, 11),
    ]);
  await page
    .getByLabel("Batch output format", { exact: true })
    .selectOption("image/webp");
  await page
    .getByRole("button", { name: "Convert pending files", exact: true })
    .click();
  const first = page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ hasText: "first.png" });
  await expect(first).toContainText("Ready");
  await page.getByRole("button", { name: "Cancel batch", exact: true }).click();
  await expect(page.locator(".editor-status")).toContainText("Batch cancelled");
  await expect(
    first.getByRole("button", { name: "Download", exact: true }),
  ).toBeEnabled();
  await expect(
    page
      .getByRole("main")
      .getByRole("listitem")
      .filter({ hasText: "last.png" }),
  ).toContainText("Pending");
  await page
    .getByRole("button", { name: "Convert pending files", exact: true })
    .click();
  await expect(page.locator(".editor-status")).toContainText("3 ready");
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { batchWorkerCounts: object }).batchWorkerCounts,
    ),
  ).toEqual({ active: 0, peak: 1 });
});

test("queue overflow preserves previously added files", async ({ page }) => {
  await page.goto("/#batch-convert");
  await page
    .locator('input[type="file"]')
    .setInputFiles(image("retained.png", 32, 20));
  await page
    .locator('input[type="file"]')
    .setInputFiles(
      Array.from({ length: 20 }, (_, i) => image(`extra-${i}.png`, 2, 2)),
    );
  await expect(page.locator(".editor-status")).toContainText("Queue limit");
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("main").getByRole("listitem")).toContainText(
    "retained.png",
  );
});
