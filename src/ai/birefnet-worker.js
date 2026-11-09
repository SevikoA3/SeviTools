// The adapter imports the verified cached ORT bundle as a local blob module.
onmessage = async ({ data }) => {
  let session, image;
  try {
    const begin = performance.now();
    self.fetch = () => {
      throw Error("Network access is disabled in the inference Worker.");
    };
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    ort.env.wasm.wasmBinary = data.wasm;
    session = await ort.InferenceSession.create(data.model, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "basic",
      executionMode: "sequential",
    });
    const loaded = performance.now();
    image = await createImageBitmap(data.image);
    if (image.width * image.height > 16777216)
      throw Error("BiRefNet output is limited to 16 megapixels.");
    const width = image.width,
      height = image.height,
      small = new OffscreenCanvas(512, 512),
      ctx = small.getContext("2d");
    ctx.drawImage(image, 0, 0, 512, 512);
    const rgba = ctx.getImageData(0, 0, 512, 512).data,
      chw = new Float32Array(3 * 512 * 512),
      mean = [0.485, 0.456, 0.406],
      std = [0.229, 0.224, 0.225];
    for (let i = 0; i < 512 * 512; i++)
      for (let c = 0; c < 3; c++)
        chw[c * 512 * 512 + i] = (rgba[4 * i + c] / 255 - mean[c]) / std[c];
    const input = new ort.Tensor("float32", chw, [1, 3, 512, 512]),
      out = await session.run({ input_image: input }),
      mask = out.output_image;
    if (!mask || mask.dims.join(",") !== "1,1,512,512")
      throw Error("BiRefNet returned an unexpected mask.");
    const alpha = ctx.createImageData(512, 512);
    for (let i = 0; i < mask.data.length; i++) {
      const v = mask.data[i];
      if (!Number.isFinite(v))
        throw Error("BiRefNet returned an invalid mask.");
      alpha.data[4 * i + 3] = Math.round(255 / (1 + Math.exp(-v)));
    }
    ctx.putImageData(alpha, 0, 0);
    input.dispose();
    for (const t of Object.values(out)) t.dispose();
    const canvas = new OffscreenCanvas(width, height),
      output = canvas.getContext("2d");
    output.drawImage(image, 0, 0);
    image.close();
    image = undefined;
    output.globalCompositeOperation = "destination-in";
    output.drawImage(small, 0, 0, width, height);
    output.globalCompositeOperation = "source-over";
    const png = await canvas.convertToBlob({ type: "image/png" });
    await session.release();
    session = undefined;
    postMessage({
      png,
      width,
      height,
      loadMs: loaded - begin,
      totalMs: performance.now() - begin,
    });
  } catch (e) {
    postMessage({ error: e instanceof Error ? e.message : String(e) });
  } finally {
    image?.close();
    await session?.release();
  }
};
