import type { ModelManifest } from "./model-cache";
export const BIREFNET: ModelManifest = {
  cache: "sevitools-model-birefnet-20e3fb3e-ort1.31.1",
  directory: "birefnet",
  files: [
    {
      name: "ort.wasm.bundle.min.mjs",
      url: "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort.wasm.bundle.min.mjs",
      bytes: 77024,
      sha256:
        "51bd7168175767324ab0acfcfc4ca94a096a3826e3ebac9ccc4f195eb865f8dd",
    },
    {
      name: "ort-wasm-simd-threaded.wasm",
      url: "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.wasm",
      bytes: 14848852,
      sha256:
        "4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d",
    },
    {
      name: "birefnet_lite_512_fp16w.onnx",
      url: "https://huggingface.co/clevr-tools/birefnet-lite-web/resolve/f01535dcce4c28a8688ee631ca15719b779b3f86/birefnet_lite_512_fp16w.onnx",
      bytes: 101066931,
      sha256:
        "20e3fb3e7bbb75e0b4f152759413a6ab19a599a1c2e1db7ce7741792eaf639fb",
    },
  ],
};
