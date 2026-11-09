# MediaPipe SelfieSegmenter, optional local assets

Model: Google MediaPipe Selfie Segmentation general/square float16, version **1**.
Model source: https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite
Runtime assets are pinned to `@mediapipe/tasks-vision@0.10.35` and fetched from jsDelivr only after an explicit user action. The model and runtime are SHA-256 verified before caching. No media is sent to these hosts; segmentation runs locally.

Runtime: `@mediapipe/tasks-vision` **0.10.35**, unmodified npm `vision_bundle.cjs`, CPU SIMD WASM loader/binary. No npm lifecycle code is used. The CJS export object and loader are concatenated into a private classic Worker only after size/SHA-256 verification. `self.Module.wasmBinary` supplies the verified WASM; no runtime fetch/import, CDN access during inference, tracking wrapper or cloud fallback is needed. Lack of SIMD/support produces an error, not a different model.

## Integrity

| File                      |    Bytes | SHA-256                                                          |
| ------------------------- | -------: | ---------------------------------------------------------------- |
| vision_bundle.cjs         |   137566 | 7fba4f9807297e229371318df577e96fc9f1b3d93e79075e3798ade2fc790c9e |
| vision_wasm_internal.js   |   322044 | e7fd9858e8e8f221d9b96eddc11f8e077f263e0b7bbd79d3cbe882b134274f8c |
| vision_wasm_internal.wasm | 11153617 | 6a5c64584c2ab61c763b6e204afbdbc7ce1caf7f5216187322bca8df94f646bc |
| selfie_segmenter.tflite   |   249537 | 191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b |

Total **11,862,764 bytes**, decimal 11.9 MB. Memory is larger. Download is explicit and not shell precached. Each file is reverified on inference. Delete removes only this model's cache.

## License and attribution

Google LLC, MediaPipe. Runtime is Apache-2.0; full repository license including its extra attribution is included as `LICENSE`, from https://raw.githubusercontent.com/google-ai-edge/mediapipe/v0.10.35/LICENSE .

The **model itself**, not just documentation/runtime, is explicitly licensed Apache License, Version 2.0 on page 1 of the Google model card: https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MediaPipe%20Selfie%20Segmentation.pdf . Card authors: Tingbo Hou, Siargey Pisarchyk, Karthik Raveendran (Google), May 6, 2021. A research copy and checksum remain local under `validation/models/selfie/`, not in the hosted source or build.

The model targets prominent humans near the camera. It is not general object removal, surveillance, identity recognition or life-critical decision support. Hair, fingers, occlusion, distance, poor light and transparent edges can be wrong. Upstream benchmark numbers are not SeviTools measurements.

## Adapter and validation limits

Image editor only. Processes the **current full-resolution composition** (maximum 16 MP), preserving its original alpha. The runtime handles resize/normalization. This TFLite model returns **one confidence mask**, person probability; do not use category-index 1 (the inspected category mask used 0/255). Confidence is multiplied with existing alpha and exported as PNG. Applying creates a new local asset/clip, with Undo and original source retained. Changing the composition invalidates the displayed result.

Actual astronaut fixture: face/jacket confidence 1, background near zero. Browser integration tests inspect downloaded alpha with Pillow, apply/export, Undo byte-identical original, consent, offline, corrupt bytes, cancel partial download and retry. This is limited fixture acceptance, not a diverse portrait/edge-quality certification, mobile-device or universal performance claim.

**Rejected runtime:** 1.2.2 was tested only in an isolated research probe; it attempted `POST https://odml.pa.googleapis.com/v1/log` at close. The request was blocked before transmission. That runtime is NOT shipped. The unmodified 0.10.35 probe returned the same sampled probabilities with only local requests. Production permits connections only to the pinned artifact hosts and their CDN redirects, not the rejected telemetry endpoint. The inference Worker rejects fetch calls.
