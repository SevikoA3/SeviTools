// Isolated artifact probe, not an enabled application feature or quality certificate.
import { chromium } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve("validation/models/mirage");
const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
const network = [];
const worker = `importScripts('/cactus.js');
onmessage = async (event) => {
  try {
    const begin = performance.now();
    const wasm = await (await fetch('/cactus.wasm')).arrayBuffer();
    const module = await createCactus({ wasmBinary: wasm });
    const modelBytes = await (await fetch('/mirage.cact')).arrayBuffer();
    const model = new Uint8Array(modelBytes);
    const modelPointer = module._malloc(model.length);
    module.HEAPU8.set(model, modelPointer);
    const loadResult = module._cactus_load(modelPointer, BigInt(model.length));
    module._free(modelPointer);
    if (loadResult < 0) {
      throw new Error(module.ccall('cactus_last_error', 'string', [], []));
    }
    const loaded = performance.now();
    const fixture = await (await fetch('/fixture.png')).blob();
    const image = await createImageBitmap(fixture);
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    image.close();
    const rgba = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const rgb = new Uint8Array(canvas.width * canvas.height * 3);
    for (let inputIndex = 0, outputIndex = 0; inputIndex < rgba.length; inputIndex += 4) {
      rgb[outputIndex++] = rgba[inputIndex];
      rgb[outputIndex++] = rgba[inputIndex + 1];
      rgb[outputIndex++] = rgba[inputIndex + 2];
    }
    const pixels = module._malloc(rgb.length);
    const out = module._malloc(1024 * 1024);
    module.HEAPU8.set(rgb, pixels);
    const runs = [];
    for (let index = 0; index < 2; index++) {
      const start = performance.now();
      const count = module.ccall(
        'cactus_describe',
        'number',
        ['number', 'number', 'number', 'string', 'string', 'string', 'number', 'number'],
        [
          pixels,
          canvas.width,
          canvas.height,
          JSON.stringify({
            sections: ['scene', 'objects'],
            max_objects: 8,
            max_tokens: event.data.maxTokens,
          }),
          'en',
          '',
          out,
          1024 * 1024,
        ],
      );
      if (count < 0) {
        throw new Error(module.ccall('cactus_last_error', 'string', [], []));
      }
      runs.push({
        ms: performance.now() - start,
        count,
        text: module.UTF8ToString(out),
        heapBytes: module.HEAPU8.buffer.byteLength,
      });
    }
    module._free(pixels);
    module._free(out);
    postMessage({ loadMs: loaded - begin, models: module._cactus_models(), runs });
  } catch (error) {
    postMessage({ error: String(error), stack: error.stack });
  }
};`;
await page.route("**/*", async (route) => {
  const url = new URL(route.request().url());
  network.push(url.href);
  if (url.origin !== "http://sevitools-probe.test")
    throw new Error(`Unexpected network ${url.origin}`);
  if (url.pathname === "/")
    return route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Local artifact probe</title>",
    });
  if (url.pathname === "/probe.js")
    return route.fulfill({ contentType: "text/javascript", body: worker });
  const files = {
    "/cactus.js": "cactus.js",
    "/cactus.wasm": "cactus.wasm",
    "/mirage.cact": "mirage.cact",
  };
  if (files[url.pathname])
    return route.fulfill({
      body: await readFile(path.join(root, files[url.pathname])),
      contentType: url.pathname.endsWith(".js")
        ? "text/javascript"
        : "application/octet-stream",
    });
  if (url.pathname === "/fixture.png")
    return route.fulfill({
      body: await readFile(
        path.resolve(process.env.MIRAGE_IMAGE || "tests/fixtures/image.png"),
      ),
      contentType: "image/png",
    });
  return route.fulfill({ status: 404, body: "Not found" });
});
try {
  await page.goto("http://sevitools-probe.test/");
  const maxTokens = Number(process.env.MIRAGE_TOKENS || 1536);
  const result = await page.evaluate(
    (maxTokens) =>
      new Promise((resolve, reject) => {
        const worker = new Worker("/probe.js");
        worker.onmessage = (e) => {
          worker.terminate();
          resolve(e.data);
        };
        worker.onerror = (e) => reject(new Error(e.message));
        worker.postMessage({ maxTokens });
      }),
    maxTokens,
  );
  const report = {
    scope:
      "Isolated pinned artifact probe; not application integration or full quality acceptance",
    image: process.env.MIRAGE_IMAGE || "tests/fixtures/image.png",
    maxTokens,
    ...result,
    network,
  };
  const name = path.basename(report.image, path.extname(report.image));
  await writeFile(
    path.resolve(`validation/mirage-probe-${name}-${maxTokens}.json`),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report));
  if (result.error) process.exitCode = 1;
} finally {
  await browser.close();
}
