import type { ModelManifest } from "./model-cache";
export const SELFIE: ModelManifest = {
  cache: "sevitools-model-selfie-0.10.35-191ac952",
  directory: "selfie",
  files: [
    {
      name: "vision_bundle.cjs",
      url: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/vision_bundle.cjs",
      bytes: 137566,
      sha256:
        "7fba4f9807297e229371318df577e96fc9f1b3d93e79075e3798ade2fc790c9e",
    },
    {
      name: "vision_wasm_internal.js",
      url: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm/vision_wasm_internal.js",
      bytes: 322044,
      sha256:
        "e7fd9858e8e8f221d9b96eddc11f8e077f263e0b7bbd79d3cbe882b134274f8c",
    },
    {
      name: "vision_wasm_internal.wasm",
      url: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm/vision_wasm_internal.wasm",
      bytes: 11153617,
      sha256:
        "6a5c64584c2ab61c763b6e204afbdbc7ce1caf7f5216187322bca8df94f646bc",
    },
    {
      name: "selfie_segmenter.tflite",
      url: "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite",
      bytes: 249537,
      sha256:
        "191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b",
    },
  ],
};
