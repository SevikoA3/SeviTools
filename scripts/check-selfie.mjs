// Isolated real-artifact probe, not application or general-quality acceptance.
import { chromium } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
const root = path.resolve("validation/models/selfie");
const runtimeRoot = path.join(
  root,
  process.env.SELFIE_RUNTIME || "runtime-0.10.35/package",
);
const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});
const page = await browser.newPage(),
  network = [];
const worker = `importScripts('/vision_bundle.js');
const Vision = self.Vision || self.exports;

onmessage = async () => {
  try {
    const start = performance.now();
    const segmenter = await Vision.ImageSegmenter.createFromOptions(
      { wasmLoaderPath: '/runtime.js', wasmBinaryPath: '/runtime.wasm' },
      {
        baseOptions: {
          modelAssetBuffer: new Uint8Array(
            await (await fetch('/model.tflite')).arrayBuffer(),
          ),
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        outputCategoryMask: true,
        outputConfidenceMasks: true,
      },
    );
    const loaded = performance.now();
    const fixture = await (await fetch('/fixture.png')).blob();
    const image = await createImageBitmap(fixture);
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    image.close();
    const runs = [];
    let alpha;

    for (let index = 0; index < 2; index++) {
      const inferenceStart = performance.now();
      segmenter.segment(canvas, (result) => {
        const masks = result.confidenceMasks;
        alpha = new Float32Array(masks.at(-1).getAsFloat32Array());
        const categoryMask = result.categoryMask.getAsUint8Array();
        runs.push({
          ms: performance.now() - inferenceStart,
          labels: segmenter.getLabels(),
          count: masks.length,
          width: masks[0].width,
          height: masks[0].height,
          min: Math.min(...alpha.slice(0, 10000)),
          categoryAt: [
            categoryMask[110 * canvas.width + 200],
            categoryMask[10 * canvas.width + 10],
          ],
          samples: [
            alpha[110 * canvas.width + 200],
            alpha[330 * canvas.width + 240],
            alpha[10 * canvas.width + 10],
            alpha[200 * canvas.width + 500],
          ],
        });
      });
    }

    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let index = 0; index < alpha.length; index++) {
      pixels.data[index * 4 + 3] = Math.round(255 * alpha[index]);
    }
    context.putImageData(pixels, 0, 0);
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    const png = await blob.arrayBuffer();
    segmenter.close();
    postMessage({ loadMs: loaded - start, runs, png }, [png]);
  } catch (error) {
    postMessage({ error: String(error), stack: error.stack });
  }
};
`;
await page.route("**/*", async (route) => {
  const u = new URL(route.request().url());
  network.push(u.href);
  if (u.origin !== "http://sevitools-probe.test")
    return route.abort("blockedbyclient");
  if (u.pathname === "/")
    return route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Selfie local probe</title>",
    });
  if (u.pathname === "/probe.js")
    return route.fulfill({ contentType: "text/javascript", body: worker });
  const files = {
    "/vision_bundle.js": path.join(runtimeRoot, "vision_bundle.js"),
    "/runtime.js": path.join(runtimeRoot, "wasm/vision_wasm_internal.js"),
    "/runtime.wasm": path.join(runtimeRoot, "wasm/vision_wasm_internal.wasm"),
    "/model.tflite": path.join(root, "selfie_segmenter.tflite"),
    "/fixture.png": path.resolve(
      process.env.SELFIE_IMAGE || "tests/fixtures/ai/mirage/astronaut.png",
    ),
  };
  if (files[u.pathname]) {
    let body;
    if (u.pathname === "/vision_bundle.js" && runtimeRoot.includes("0.10.35"))
      body = Buffer.concat([
        Buffer.from("var exports={};\n"),
        await readFile(path.join(runtimeRoot, "vision_bundle.cjs")),
      ]);
    else body = await readFile(files[u.pathname]);
    return route.fulfill({
      body,
      contentType: u.pathname.endsWith(".js")
        ? "text/javascript"
        : "application/octet-stream",
    });
  }
  return route.fulfill({ status: 404, body: "Not found" });
});
try {
  await page.goto("http://sevitools-probe.test/");
  const result = await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const worker = new Worker("/probe.js"),
          timer = setTimeout(() => {
            worker.terminate();
            reject(Error("Probe timed out"));
          }, 30000);
        worker.onmessage = (e) => {
          clearTimeout(timer);
          const data = e.data;
          if (data.png) data.png = Array.from(new Uint8Array(data.png));
          worker.terminate();
          resolve(data);
        };
        worker.onerror = (e) => {
          clearTimeout(timer);
          reject(Error(e.message));
        };
        worker.postMessage({});
      }),
  );
  if (result.png) {
    await writeFile(
      path.join(root, "astronaut-alpha.png"),
      Buffer.from(result.png),
    );
    delete result.png;
  }
  const report = {
    scope:
      "Real MediaPipe CPU WASM in classic Worker. Two calls to one runtime, not full app, browser peak memory, or universal mask quality.",
    ...result,
    network,
  };
  await writeFile(
    path.resolve(process.env.SELFIE_REPORT || "validation/selfie-probe.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report));
  if (
    result.error ||
    network.some((u) => !u.startsWith("http://sevitools-probe.test/"))
  )
    process.exitCode = 1;
} finally {
  await browser.close();
}
