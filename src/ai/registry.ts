export interface ModelInfo {
  id: string;
  name: string;
  size: string;
  purpose: string;
  status: "blocked" | "ready";
  blocker: string;
  source: string;
}
export const models: ModelInfo[] = [
  {
    id: "mirage",
    name: "Mirage · Cactus WASM",
    size: "22.9 MB model + runtime",
    purpose:
      "Image/frame descriptions and object proposals. English output is expected; recognition can be wrong.",
    status: "ready",
    blocker:
      "Image/frame descriptions are available in the editor after explicit download. Results may be wrong; validation is limited to the tested fixtures and desktop browser, not physical phones.",
    source: "https://cactuscompute.com/blog/mirage",
  },
  {
    id: "selfie",
    name: "MediaPipe SelfieSegmenter",
    size: "11.9 MB model + runtime",
    purpose: "Human-only background removal, not general object removal.",
    status: "ready",
    blocker:
      "Transparent PNG output in the image editor after explicit download. Hair, fingers, and difficult conditions can fail; not tested on physical phones.",
    source:
      "https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter/web_js",
  },
  {
    id: "gtcrn",
    name: "GTCRN WASM",
    size: "13.3 MB model + runtime",
    purpose:
      "Speech denoising through a 16 kHz mono pipeline; not full-band music restoration or vocal separation.",
    status: "ready",
    blocker:
      "Browser integration downloads pinned public artifacts only after explicit consent. Peak memory, diverse speech, and physical-phone behavior remain unverified; the embedded ONNX Runtime build provenance is not established.",
    source: "https://github.com/Xiaobin-Rong/gtcrn",
  },
  {
    id: "birefnet",
    name: "BiRefNet_lite · browser-patched",
    size: "116.0 MB model + runtime",
    purpose:
      "General background removal using the 512-pixel CPU/WASM path. No 768 WebGPU path.",
    status: "ready",
    blocker:
      "The pinned CPU/WASM path has limited fixture-based browser checks. Fine edges and diverse images, full resource limits, and physical-phone behavior remain unverified.",
    source: "https://huggingface.co/clevr-tools/birefnet-lite-web",
  },
  {
    id: "upscale",
    name: "Real-ESRGAN General x4v3",
    size: "Not verified for browser delivery",
    purpose:
      "Local 4× super-resolution with tiled overlap. A normal resize is not a substitute.",
    status: "blocked",
    blocker:
      "Browser conversion, tile-seam quality, shipped weight provenance/licensing, and resource gates have not passed validation.",
    source: "https://github.com/xinntao/Real-ESRGAN",
  },
];
