// MediaPipe confidence mask is a single person probability, not class-index 1.
onmessage = async ({ data }) => {
  let segmenter, image;
  try {
    const begin = performance.now();
    self.fetch = () => {
      throw Error("Network access is disabled in the inference Worker.");
    };
    self.Module = { wasmBinary: new Uint8Array(data.wasm) };
    segmenter = await exports.ImageSegmenter.createFromOptions(
      { wasmLoaderPath: "", wasmBinaryPath: "" },
      {
        baseOptions: {
          modelAssetBuffer: new Uint8Array(data.model),
          delegate: "CPU",
        },
        runningMode: "IMAGE",
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      },
    );
    const loaded = performance.now();
    image = await createImageBitmap(data.image);
    if (image.width * image.height > 16777216)
      throw Error("SelfieSegmenter output is limited to 16 megapixels.");
    const canvas = new OffscreenCanvas(image.width, image.height),
      ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    image.close();
    image = undefined;
    let alpha;
    segmenter.segment(canvas, (r) => {
      if (r.confidenceMasks?.length !== 1)
        throw Error("The model returned an unexpected person mask.");
      const mask = r.confidenceMasks[0];
      if (mask.width !== canvas.width || mask.height !== canvas.height)
        throw Error("Mask dimensions do not match the image.");
      alpha = new Float32Array(mask.getAsFloat32Array());
    });
    if (!alpha) throw Error("The model did not return a mask.");
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < alpha.length; i++) {
      if (!Number.isFinite(alpha[i])) throw Error("The model returned an invalid mask.");
      pixels.data[4 * i + 3] = Math.round(
        pixels.data[4 * i + 3] * Math.max(0, Math.min(1, alpha[i])),
      );
    }
    ctx.putImageData(pixels, 0, 0);
    const png = await canvas.convertToBlob({ type: "image/png" });
    postMessage({
      png,
      width: canvas.width,
      height: canvas.height,
      loadMs: loaded - begin,
      totalMs: performance.now() - begin,
    });
  } catch (e) {
    postMessage({ error: e instanceof Error ? e.message : String(e) });
  } finally {
    image?.close();
    segmenter?.close();
  }
};
