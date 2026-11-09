# BiRefNet lite, 512 CPU/WASM

Optional local download, not part of the offline shell. Total inference assets: 115,992,807 bytes. After explicit user consent, verified artifacts download directly from pinned Hugging Face and jsDelivr HTTPS URLs. No media is sent, no cloud inference or telemetry occurs, and no artifact downloads automatically. Inference reads and SHA-256 verifies cached artifacts, transfers weights/WASM to a disposable Worker and rejects runtime fetches. Cancel terminates that Worker.

## Provenance and licenses

- Model: `clevr-tools/birefnet-lite-web` at `f01535dcce4c28a8688ee631ca15719b779b3f86`, `birefnet_lite_512_fp16w.onnx`, 101,066,931 bytes, SHA-256 `20e3fb3e7bbb75e0b4f152759413a6ab19a599a1c2e1db7ce7741792eaf639fb`. MIT, Zheng Peng (2024), clevr (2026); unmodified `LICENSE` and `NOTICE` included. https://huggingface.co/clevr-tools/birefnet-lite-web/tree/f01535dcce4c28a8688ee631ca15719b779b3f86
- Runtime: npm `onnxruntime-web@1.31.1`, MIT Microsoft, with upstream `ORT-LICENSE` and `ORT-ThirdPartyNotices.txt` (the upstream notice covers more platforms than this CPU WASM build). https://github.com/microsoft/onnxruntime/tree/rel-1.31.1
- `ort-wasm-simd-threaded.wasm` is unmodified, 14,848,852 bytes, SHA-256 `4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d`.
- The runtime JavaScript is the unmodified `ort.wasm.bundle.min.mjs`, 77,024 bytes, SHA-256 `51bd7168175767324ab0acfcfc4ca94a096a3826e3ebac9ccc4f195eb865f8dd`, from `https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort.wasm.bundle.min.mjs`. It is imported as a checksum-verified local blob module in the inference Worker. It uses the pinned WASM listed above, supplied directly as binary data, and does not request the network.

## Contract and limits

RGB is stretched to 512 square, divided by 255, normalized with ImageNet means (0.485, 0.456, 0.406) and standard deviations (0.229, 0.224, 0.225), NCHW float32. `input_image` → `output_image`, logits sigmoid, mask interpolated back to composition size and multiplied with existing alpha. No threshold that pretends uncertain edges are exact. Output PNG uses the current full-resolution composition, up to 16 megapixels. Original assets stay available to Undo.

Only the 512 CPU/WASM path is implemented. 768 WebGPU is not implemented. Portrait and coffee fixtures provide limited person/object and background pixel evidence, not a representative matting benchmark. Transparent glass, hair, fine detail, multiple ambiguous subjects and difficult backgrounds can fail. Inspect the result before applying. Desktop probe first/repeat calls were about 7 seconds each, excluding a roughly 3-second session load. Physical phones, Firefox and Safari have not been certified. Download size is not peak memory. Resource results remain local in `validation/resource-measurements.json`, not in the hosted source or build and not an assurance that every 16MP input fits every device. Explicit downloads contact `huggingface.co` (which may redirect to its CDN) and `cdn.jsdelivr.net`; model processing remains local.
