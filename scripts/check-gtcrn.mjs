import { chromium } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import path from "node:path";

const modelDirectory = path.resolve("validation/models/gtcrn");
const runtimeName = "sherpa-onnx-wasm-main-speech-enhancement";
const network = [];

execFileSync("ffmpeg", [
  "-y",
  "-v",
  "error",
  "-f",
  "lavfi",
  "-i",
  "flite=text='Local speech processing should keep the voice clear and reduce the background noise. This is an independent speech quality fixture.':voice=slt",
  "-ar",
  "48000",
  "-ac",
  "2",
  path.join(modelDirectory, "clean.wav"),
]);

const fixtureScript = [
  "import wave, numpy as np",
  "from pathlib import Path",
  "directory = Path(__MODEL_DIRECTORY__)",
  "with wave.open(str(directory / 'clean.wav'), 'rb') as audio:",
  "    rate = audio.getframerate()",
  "    samples = np.frombuffer(audio.readframes(audio.getnframes()), dtype='<i2')",
  "    samples = samples.reshape(-1, 2).astype(np.float32) / 32768",
  "samples = np.pad(samples, ((rate, 2 * rate), (0, 0)))",
  "noise = np.random.default_rng(92).normal(0, 0.025, samples.shape[0]).astype(np.float32)",
  "noisy = np.clip(samples + noise[:, None], -1, 1)",
  "(directory / 'noisy.f32').write_bytes(noisy.mean(axis=1).astype('<f4').tobytes())",
  "(directory / 'clean.f32').write_bytes(samples.mean(axis=1).astype('<f4').tobytes())",
  "with wave.open(str(directory / 'noisy.wav'), 'wb') as audio:",
  "    audio.setnchannels(2)",
  "    audio.setsampwidth(2)",
  "    audio.setframerate(rate)",
  "    audio.writeframes((noisy * 32767).astype('<i2').tobytes())",
].join("\n").replace("__MODEL_DIRECTORY__", JSON.stringify(modelDirectory));

execFileSync("python3", ["-c", fixtureScript]);

const runtime = await readFile(
  path.join(modelDirectory, runtimeName + ".js"),
  "utf8",
);
const adapter = await readFile(
  path.join(modelDirectory, "sherpa-onnx-speech-enhancement.js"),
  "utf8",
);
const workerPrefix = [
  "onmessage = async ({ data }) => {",
  "  try {",
  "    const begin = performance.now();",
  "    let resolveRuntime;",
  "    let rejectRuntime;",
  "    const initialized = new Promise((resolve, reject) => {",
  "      resolveRuntime = resolve;",
  "      rejectRuntime = reject;",
  "    });",
  "    self.fetch = () => {",
  "      throw Error('Unexpected inference network');",
  "    };",
  "    var Module = {",
  "      wasmBinary: data.wasm,",
  "      getPreloadedPackage: () => data.model,",
  "      onRuntimeInitialized: () => resolveRuntime(),",
  "      onAbort: (error) => rejectRuntime(Error(error)),",
  "    };",
].join("\n");
const workerSuffix = [
  "    await initialized;",
  "    const loaded = performance.now();",
  "    const denoiser = createOfflineSpeechDenoiser(Module);",
  "    const runs = [];",
  "    let enhancedAudio;",
  "    for (let index = 0; index < 2; index++) {",
  "      const start = performance.now();",
  "      enhancedAudio = denoiser.run(data.samples, 48000);",
  "      runs.push({",
  "        ms: performance.now() - start,",
  "        sampleRate: enhancedAudio.sampleRate,",
  "        length: enhancedAudio.samples.length,",
  "      });",
  "    }",
  "    denoiser.free();",
  "    postMessage(",
  "      { loadMs: loaded - begin, runs, samples: enhancedAudio.samples },",
  "      [enhancedAudio.samples.buffer],",
  "    );",
  "  } catch (error) {",
  "    postMessage({ error: String(error), stack: error.stack });",
  "  }",
  "};",
].join("\n");
const worker = workerPrefix + "\n" + runtime + "\n" + adapter + "\n" + workerSuffix;

const server = createServer((request, response) => {
  network.push(request.url);

  if (request.url === "/") {
    response.setHeader("Content-Type", "text/html");
    response.end("<!doctype html><title>GTCRN local probe</title>");
    return;
  }

  if (request.url === "/worker.js") {
    response.setHeader("Content-Type", "text/javascript");
    response.end(worker);
    return;
  }

  const files = {
    "/wasm": runtimeName + ".wasm",
    "/model": runtimeName + ".data",
    "/samples": "noisy.f32",
  };
  const file = files[request.url];
  if (!file) {
    response.writeHead(404);
    response.end();
    return;
  }

  createReadStream(path.join(modelDirectory, file)).pipe(response);
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox"],
});

try {
  const page = await browser.newPage();
  const address = server.address();
  await page.goto("http://127.0.0.1:" + address.port + "/");
  const result = await page.evaluate(async () => {
    const urls = ["/wasm", "/model", "/samples"];
    const buffers = await Promise.all(
      urls.map(async (url) => (await fetch(url)).arrayBuffer()),
    );
    const [wasm, model, sampleBytes] = buffers;

    return new Promise((resolve, reject) => {
      const worker = new Worker("/worker.js");
      const timer = setTimeout(() => {
        worker.terminate();
        reject(Error("GTCRN probe timed out"));
      }, 30000);

      worker.onmessage = (event) => {
        clearTimeout(timer);
        const data = event.data;
        if (data.samples) data.samples = Array.from(data.samples);
        worker.terminate();
        resolve(data);
      };
      worker.onerror = (event) => {
        clearTimeout(timer);
        worker.terminate();
        reject(Error(event.message));
      };
      worker.postMessage(
        { wasm, model, samples: new Float32Array(sampleBytes) },
        [wasm, model, sampleBytes],
      );
    });
  });

  if (result.samples) {
    const samples = new Float32Array(result.samples);
    await writeFile(
      path.join(modelDirectory, "enhanced.f32"),
      Buffer.from(samples.buffer),
    );
    delete result.samples;
  }

  const report = {
    ...result,
    network,
    scope:
      "Real pinned Sherpa/GTCRN, stereo speech downmixed to mono at 48k then runtime resampled to 16k; isolated probe, not app acceptance.",
  };
  await writeFile(
    path.resolve("validation/gtcrn-probe.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report));
  if (result.error) process.exitCode = 1;
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
