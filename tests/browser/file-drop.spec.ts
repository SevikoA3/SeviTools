import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";

async function drop(page: Page, selector: string, names: string[]) {
  const data = await page.evaluateHandle((names) => {
    const transfer = new DataTransfer();
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 20;
    const bytes = Uint8Array.from(
      atob(canvas.toDataURL("image/png").split(",")[1]),
      (c) => c.charCodeAt(0),
    );
    for (const name of names)
      transfer.items.add(new File([bytes], name, { type: "image/png" }));
    return transfer;
  }, names);
  await page
    .locator(selector)
    .dispatchEvent("dragenter", { dataTransfer: data });
  await page
    .locator(selector)
    .dispatchEvent("dragover", { dataTransfer: data });
  await page.locator(selector).dispatchEvent("drop", { dataTransfer: data });
  await data.dispose();
}

test("compressor accepts a file drop and rejects multiple replacements without losing the source", async ({
  page,
}) => {
  await page.goto("/#compress");
  await drop(page, ".compression-source", ["dropped.png"]);
  await expect(
    page.getByLabel("Compression width (px)", { exact: true }),
  ).toHaveValue("32");
  await page
    .getByRole("button", { name: "Estimate size", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Download compressed image",
      exact: true,
    }),
  ).toBeEnabled();
  await drop(page, ".compression-source", ["one.png", "two.png"]);
  await expect(page.locator(".editor-status")).toContainText("one image");
  await expect(
    page.getByRole("button", {
      name: "Download compressed image",
      exact: true,
    }),
  ).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "Replace image", exact: true }),
  ).toBeEnabled();
});

test("batch accepts multiple dropped files and retains files from earlier drops", async ({
  page,
}) => {
  await page.goto("/#batch-convert");
  await drop(page, ".batch-drop-area", ["one.png", "two.png"]);
  await drop(page, ".batch-drop-area", ["three.png"]);
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(3);
  await page
    .getByRole("button", { name: "Convert pending files", exact: true })
    .click();
  await expect(page.locator(".editor-status")).toContainText("3 ready");
  await expect(page.locator(".batch-drop-area")).not.toHaveClass(/drag-active/);
});

test("existing editor still imports dropped media", async ({ page }) => {
  await page.goto("/#image");
  await drop(page, ".preview-stage", ["editor-drop.png"]);
  await expect(page.getByLabel("Rotation (°)", { exact: true })).toBeVisible();
});

for (const route of ["compress", "batch-convert"]) {
  test(`${route}: a drop during encoding cannot replace or append files`, async ({
    page,
  }) => {
    await page.goto(`/#${route}`);
    await page.locator('input[type="file"]').setInputFiles({
      name: "working.png",
      mimeType: "image/png",
      buffer: execFileSync(
        "python3",
        [
          "-c",
          "from PIL import Image; import random,sys; im=Image.frombytes('RGB',(2000,2000),random.Random(42).randbytes(12000000)); im.save(sys.stdout.buffer,format='PNG')",
        ],
        { maxBuffer: 16 * 1024 * 1024 },
      ),
    });
    if (route === "compress") {
      await expect(
        page.getByLabel("Compression format", { exact: true }),
      ).toBeEnabled();
      await page
        .getByLabel("Compression format", { exact: true })
        .selectOption("image/webp");
      await page
        .getByRole("button", { name: "Estimate size", exact: true })
        .click();
      await drop(page, ".compression-source", ["must-not-replace.png"]);
      await expect(
        page.getByLabel("Compression width (px)", { exact: true }),
      ).toHaveValue("2000");
      await expect(
        page.getByRole("button", {
          name: "Download compressed image",
          exact: true,
        }),
      ).toBeEnabled();
    } else {
      await page
        .getByLabel("Batch output format", { exact: true })
        .selectOption("image/webp");
      await page
        .getByRole("button", { name: "Convert pending files", exact: true })
        .click();
      await drop(page, ".batch-drop-area", ["must-not-append.png"]);
      await expect(page.locator(".editor-status")).toContainText("1 ready");
      await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
    }
  });
}
