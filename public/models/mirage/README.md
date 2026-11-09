# Mirage / Cactus 4.0.0

Optional local inference assets, never app-shell precached. Download only with the editor's explicit action. Runtime and model artifacts are fetched from the pinned Hugging Face revisions below and SHA-256 verified. Hugging Face may redirect artifact requests to its CDN. No media upload, Python package, telemetry wrapper, or cloud fallback is used; inference remains local.

Runtime revision: `Cactus-Compute/cactus@1a028f5a3972b67dd8d8752f882113d475e7ec4c`, `releases/4.0.0/wasm/`. License: Apache-2.0, see `LICENSE`. Model revision: `Cactus-Compute/mirage@3d03cee88c0acbe4e71b94b567ab14e6e55f40c9`, model-card license Apache-2.0. A standalone LICENSE is not present in that model repository; attribution follows its explicit model-card declaration, not an inference from the runtime license.

| File        |    Bytes | SHA-256                                                          |
| ----------- | -------: | ---------------------------------------------------------------- |
| cactus.js   |    63150 | bb61bcf0c48712bfb9cd0ade8f0748889dfde9944ac308220f42afbc605f82bc |
| cactus.wasm |  1241703 | 4198b30795ded7739fe6c9e80bf26d5a844767c081574d40c8dc0487cde8b4b6 |
| mirage.cact | 21611043 | 4249a0f7515272ff76b9414bec17d7e7daf84b15b66c7fb4f17fce1e66f9f237 |

Source and release manifest: https://huggingface.co/Cactus-Compute/cactus/tree/1a028f5a3972b67dd8d8752f882113d475e7ec4c/releases/4.0.0

Model card/config: https://huggingface.co/Cactus-Compute/mirage/tree/3d03cee88c0acbe4e71b94b567ab14e6e55f40c9

Unmodified upstream runtime and weights. SeviTools wraps the runtime in a temporary classic Worker and releases that Worker after each operation/cancel. RGB input comes from the actual editor composition at the selected playhead, preview resolution, at most 1024 pixels on the longest side, with transparent regions composited on white. Output is descriptive JSON, not an image transformation. Boxes use upstream coordinates 0–1000, and are predictions, not verified ground truth.

The adapter asks for English scene/object/bbox/score output, at most 8 objects and 1536 tokens. Token refinement on coffee/person fixtures found 128 tokens could omit real objects; 512 and 1536 produced matching structured results. These are limited desktop fixtures, not a general accuracy, Indonesian-language, physical-phone, mask-quality or safety-critical recognition guarantee. Model predictions can omit or invent objects. Do not use them as reliable facts without review.

The model cache is separate from shell caches, verifies byte length and SHA-256 at install and use, can run offline after install, and can be deleted without touching media. Browser eviction or private mode can remove it. The application does not include automatic downloads of other AI models.
