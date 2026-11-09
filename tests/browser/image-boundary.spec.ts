import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { writeFile, unlink } from "node:fs/promises";
import path from "node:path";

test("compressor accepts the same 4096-square boundary as the existing editor", async ({
  page,
}) => {
  const file = path.resolve("validation/compression-4096-boundary.png");
  await writeFile(
    file,
    execFileSync("python3", [
      "-c",
      "from PIL import Image; import sys; Image.new('RGB',(4096,4096),(40,120,210)).save(sys.stdout.buffer,format='PNG')",
    ]),
  );
  await page.goto("/#compress");
  await page.locator('input[type="file"]').setInputFiles(file);
  await expect(
    page.getByLabel("Compression width (px)", { exact: true }),
  ).toHaveValue("4096");
  await page
    .getByRole("button", { name: "Estimate size", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Download compressed image",
      exact: true,
    }),
  ).toBeEnabled();
  await unlink(file);
});
