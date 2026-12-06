import { chromium } from "@playwright/test";
import { createReadStream } from "node:fs";
import { createServer } from "node:http";
import { writeFile } from "node:fs/promises";
import path from "node:path";

const modelDirectory = path.resolve("validation/models/birefnet");
const network = [];
const progress = [];

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});
const page = await browser.newPage();

const worker = [
  "importScripts('/ort.wasm.min.js');",
  "onmessage = async () => {",
  "  let session;",
  "  try {",
  "    const begin = performance.now();",
  "    ort.env.wasm.numThreads = 1;",
  "    ort.env.wasm.proxy = false;",
  "    ort.env.wasm.wasmPaths = self.location.origin + '/';",
  "    const modelResponse = await fetch('/model.onnx');",
  "    const model = await modelResponse.arrayBuffer();",
  "    postMessage({ progress: 'creating session' });",
  "    session = await ort.InferenceSession.create(model, {",
  "      executionProviders: ['wasm'],",
  "      graphOptimizationLevel: 'basic',",
  "      executionMode: 'sequential',",
  "    });",
  "    const loaded = performance.now();",
  "    postMessage({ progress: 'session ready', loadMs: loaded - begin });",
  "    const fixture = await (await fetch('/fixture.png')).blob();",
  "    const image = await createImageBitmap(fixture);",
  "    const canvas = new OffscreenCanvas(512, 512);",
  "    const context = canvas.getContext('2d');",
  "    context.drawImage(image, 0, 0, 512, 512);",
  "    image.close();",
  "    const rgba = context.getImageData(0, 0, 512, 512).data;",
  "    const chw = new Float32Array(3 * 512 * 512);",
  "    const mean = [0.485, 0.456, 0.406];",
  "    const standardDeviation = [0.229, 0.224, 0.225];",
  "    for (let pixel = 0; pixel < 512 * 512; pixel++) {",
  "      for (let channel = 0; channel < 3; channel++) {",
  "        const value = rgba[4 * pixel + channel] / 255;",
  "        chw[channel * 512 * 512 + pixel] =",
  "          (value - mean[channel]) / standardDeviation[channel];",
  "      }",
  "    }",
  "    const runs = [];",
  "    let alpha;",
  "    for (let index = 0; index < 2; index++) {",
  "      const start = performance.now();",
  "      const input = new ort.Tensor('float32', chw, [1, 3, 512, 512]);",
  "      const output = await session.run({ input_image: input });",
  "      const mask = output.output_image;",
  "      if (!mask) throw Error('Unexpected output names ' + Object.keys(output));",
  "      alpha = Float32Array.from(mask.data, (value) => 1 / (1 + Math.exp(-value)));",
  "      runs.push({",
  "        ms: performance.now() - start,",
  "        dims: mask.dims,",
  "        samples: [",
  "          alpha[110 * 512 + 200],",
  "          alpha[330 * 512 + 240],",
  "          alpha[10 * 512 + 10],",
  "          alpha[200 * 512 + 500],",
  "        ],",
  "      });",
  "      input.dispose();",
  "      for (const tensor of Object.values(output)) tensor.dispose();",
  "      postMessage({ progress: 'inference complete', run: runs.at(-1) });",
  "    }",
  "    const pixels = context.getImageData(0, 0, 512, 512);",
  "    for (let index = 0; index < alpha.length; index++) {",
  "      pixels.data[4 * index + 3] = Math.round(alpha[index] * 255);",
  "    }",
  "    context.putImageData(pixels, 0, 0);",
  "    const png = await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer();",
  "    await session.release();",
  "    session = undefined;",
  "    postMessage({ loadMs: loaded - begin, runs, png }, [png]);",
  "  } catch (error) {",
  "    postMessage({ error: String(error), stack: error.stack });",
  "  } finally {",
  "    await session?.release();",
  "  }",
  "};",
].join("\n");

const server = createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  network.push({ path: url.pathname, method: request.method });

  if (url.pathname === "/") {
    response.writeHead(200, {
      "Content-Type": "text/html",
      "Content-Security-Policy":
        "default-src 'self';script-src 'self' 'wasm-unsafe-eval';worker-src 'self';connect-src 'self'",
    });
    response.end("<!doctype html><title>Local ONNX probe</title>");
    return;
  }

  if (url.pathname === "/probe.js") {
    response.writeHead(200, { "Content-Type": "text/javascript" });
    response.end(worker);
    return;
  }

  const files = {
    "/model.onnx": path.join(modelDirectory, "birefnet_lite_512_fp16w.onnx"),
    "/fixture.png": path.resolve(
      process.env.BIREFNET_IMAGE || "tests/fixtures/ai/mirage/astronaut.png",
    ),
  };
  const runtimeFiles = [
    "ort.wasm.min.js",
    "ort-wasm-simd-threaded.mjs",
    "ort-wasm-simd-threaded.wasm",
  ];
  const runtimeFile = url.pathname.slice(1);
  const file =
    files[url.pathname] ||
    (runtimeFiles.includes(runtimeFile)
      ? path.join(modelDirectory, "runtime/package/dist", runtimeFile)
      : undefined);

  if (!file) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }

  const contentType = url.pathname.endsWith(".js") || url.pathname.endsWith(".mjs")
    ? "text/javascript"
    : url.pathname.endsWith(".wasm")
      ? "application/wasm"
      : "application/octet-stream";
  response.writeHead(200, { "Content-Type": contentType });
  createReadStream(file).pipe(response);
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

try {
  const address = server.address();
  await page.goto("http://127.0.0.1:" + address.port + "/");
  await page.exposeFunction("recordProgress", (event) => {
    progress.push(event);
    console.log(JSON.stringify(event));
  });

  const result = await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const worker = new Worker("/probe.js");
        const timer = setTimeout(() => {
          worker.terminate();
          resolve({ error: "Probe exceeded 90 seconds" });
        }, 90000);

        worker.onmessage = (event) => {
          if (event.data.progress) {
            void window.recordProgress(event.data);
            return;
          }
          clearTimeout(timer);
          if (event.data.png) {
            event.data.png = Array.from(new Uint8Array(event.data.png));
          }
          worker.terminate();
          resolve(event.data);
        };
        worker.onerror = (event) => {
          clearTimeout(timer);
          worker.terminate();
          reject(Error(event.message));
        };
        worker.postMessage({});
      }),
  );

  const imageName = path.basename(
    process.env.BIREFNET_IMAGE || "astronaut.png",
    ".png",
  );
  if (result.png) {
    await writeFile(
      path.join(modelDirectory, imageName + "-alpha.png"),
      Buffer.from(result.png),
    );
    delete result.png;
  }

  const report = {
    scope:
      "Isolated pinned 512 CPU WASM probe, not app integration, whole browser memory or quality certification.",
    ...result,
    progress,
    network,
  };
  await writeFile(
    path.resolve("validation/birefnet-probe-" + imageName + ".json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report));
  if (result.error) process.exitCode = 1;
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
