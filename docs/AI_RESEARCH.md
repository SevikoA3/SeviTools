# Local AI research and validation limits

This document describes the models currently wired into SeviTools and the evidence needed before extending them. All inferences run in the browser after a user-triggered, pinned public HTTPS model/runtime download. No media is uploaded, no model is downloaded automatically, and there is no cloud fallback.

A model status of **ready** means an actual UI integration exists, not that every quality, device, memory, or licensing gate is complete. See the [feature matrix](FEATURE_MATRIX.md) for remaining release gates.

## Integrated models

| Model                             | Current use                                                         | Assets                   | Evidence and limits                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------- | ------------------------------------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mirage / Cactus 4.0.0 WASM        | Image and current composed video-frame description/object proposals | 22.9 MB model + runtime  | Real local inference, explicit consent, hash verification, offline reuse, cancellation, cache deletion, and JSON output have browser tests. English output is expected. Results may omit/invent objects and are not masks or ground truth. Limited fixtures; not certified on physical phones. See [`public/models/mirage/README.md`](../public/models/mirage/README.md).                                                                                                                                                                    |
| MediaPipe SelfieSegmenter 0.10.35 | Human-only background mask and transparent PNG output               | 11.9 MB model + runtime  | Real offline inference, verified assets, consent, apply/undo, cancellation, cache deletion, and independent alpha-pixel checks have browser tests. Difficult hair, fingers, occlusion, and light can fail. Not general-object removal or physical-phone certification. The 1.2.2 runtime was rejected after a probe attempted a telemetry POST; that runtime is not shipped. See [`public/models/selfie/README.md`](../public/models/selfie/README.md).                                                                                      |
| BiRefNet lite 512 CPU/WASM        | General image background mask and transparent PNG output            | 116.0 MB model + runtime | Real local inference, hash/license checks, offline use, apply/undo, cancel/delete, and fixture-based alpha checks exist. The 768 WebGPU path is not implemented. Fine edges and diverse inputs, worst-case memory, and physical phones remain unverified. See [`public/models/birefnet/README.md`](../public/models/birefnet/README.md).                                                                                                                                                                                                     |
| GTCRN speech enhancement          | Speech denoising for a selected audio clip                          | 13,265,624 bytes         | Pinned public-source assets, offline inference, filtered resampling, trim/source-time preservation, cancellation, undo, cache removal, and a fixture-based independent SI-SDR/quiet-region check exist. The pipeline averages stereo to mono at 16 kHz. It is not full-band music restoration or vocal separation. Diverse speech and peak-memory/device limits remain open; exact ONNX Runtime provenance inside the upstream precompiled WASM is not established. See [`public/models/gtcrn/README.md`](../public/models/gtcrn/README.md). |

## Blocked model

### Real-ESRGAN General x4v3

There is no production inference adapter or UI workflow. Research artifacts in `validation/models/upscale/` are not shipped as a working feature. Enablement requires verified upstream weight and export provenance/licenses, a browser runtime, a tiled-overlap implementation, an independent seam oracle, measured quality on real inputs, cancellation, and peak-memory gates. Ordinary resizing must not be presented as AI upscaling.

## Scope distinctions

- Mirage boxes/descriptions do not provide selectable object masks, OCR, object cutout, tracking, or video-level understanding.
- SelfieSegmenter is for prominent human subjects, not general objects.
- BiRefNet is the current general-image mask path but remains subject to visible limitations and review.
- GTCRN denoises speech, not music; unlinking an audio clip is not vocal/music separation.
- Audio transcription, subtitle generation, automatic video subtitles, and manual subtitle editing/burning are requested in the latest scope but remain unimplemented. Any future inference must run locally, validate Indonesian language and timestamp accuracy, and pass device/resource gates; no cloud fallback is permitted.
- No model results are safety-critical facts. Inspect outputs before use.

## Resource and privacy contract

- Model assets are explicitly downloaded and kept outside the offline application shell.
- Manifests pin byte counts and SHA-256 hashes; model cache can be removed independently of media/projects.
- Inference runs in disposable Workers. The UI reports model-specific size and known limits; download size is not peak memory.
- A browser may evict cache storage. Offline reuse is only expected while the assets remain cached.
- Physical phones, Firefox, and Safari have not been certified as a general support matrix.
- No model may introduce telemetry, external inference, a backend, or silent network fallback.

## YouTube downloader is separate from local AI

The YouTube downloader was explicitly requested, but no compliant browser-local download implementation has been established. YouTube's [Terms of Service](https://www.youtube.com/t/terms), section 4.1, restrict downloading or otherwise using content unless the service expressly authorizes it or the necessary prior written permission exists. [YouTube API Services policies](https://developers.google.com/youtube/terms/developer-policies) prohibit downloading/importing/backing up/caching/storing audiovisual content without prior written approval and making content available offline. Browser `fetch()` is also restricted by same-origin/CORS policy unless the remote server opts in ([MDN CORS guide](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS)); reading cross-origin media through canvas also requires CORS approval ([MDN canvas/CORS guidance](https://developer.mozilla.org/en-US/docs/Web/HTML/How_to/CORS_enabled_image)).

SeviTools will not scrape or reverse-engineer stream URLs, bypass access controls, proxy content, or claim the downloader is supported. A future implementation requires documented permission and a compliant official route that allows local file export. A server/proxy would require a separate explicit privacy decision.
