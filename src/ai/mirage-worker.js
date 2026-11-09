// Appended to the checksum-verified upstream runtime in a dedicated classic Worker.
self.onmessage = async ({ data }) => {
  try {
    const start = performance.now();
    const module = await createCactus({ wasmBinary: data.wasm });
    const weights = new Uint8Array(data.weights),
      ptr = module._malloc(weights.length);
    module.HEAPU8.set(weights, ptr);
    const loaded = module._cactus_load(ptr, BigInt(weights.length));
    module._free(ptr);
    if (loaded < 0 || !(module._cactus_models() & 4))
      throw new Error(module.ccall("cactus_last_error", "string", [], []));
    const image = await createImageBitmap(data.image);
    // Input work is bounded independently of the 16 MP editor canvas.
    const scale = Math.min(1, 1024 / Math.max(image.width, image.height));
    const canvas = new OffscreenCanvas(
      Math.max(1, Math.round(image.width * scale)),
      Math.max(1, Math.round(image.height * scale)),
    );
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      rgb = new Uint8Array(canvas.width * canvas.height * 3);
    for (let i = 0, j = 0; i < rgba.length; i += 4) {
      rgb[j++] = rgba[i];
      rgb[j++] = rgba[i + 1];
      rgb[j++] = rgba[i + 2];
    }
    const pixels = module._malloc(rgb.length),
      out = module._malloc(1024 * 1024);
    module.HEAPU8.set(rgb, pixels);
    const count = module.ccall(
      "cactus_describe",
      "number",
      [
        "number",
        "number",
        "number",
        "string",
        "string",
        "string",
        "number",
        "number",
      ],
      [
        pixels,
        canvas.width,
        canvas.height,
        JSON.stringify({
          sections: ["scene", "objects"],
          fields: ["bbox", "score"],
          max_objects: 8,
          max_tokens: 1536,
        }),
        "en",
        "",
        out,
        1024 * 1024,
      ],
    );
    if (count < 0)
      throw new Error(module.ccall("cactus_last_error", "string", [], []));
    const result = JSON.parse(module.UTF8ToString(out));
    module._free(pixels);
    module._free(out);
    self.postMessage({
      result,
      ms: performance.now() - start,
      heapBytes: module.HEAPU8.buffer.byteLength,
    });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
