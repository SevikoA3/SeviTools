# Model validation artifacts

Application manifests in `src/ai/*-manifest.ts` record the pinned public source URLs, bytes and SHA-256. Downloaded research models, probe outputs and verification reports remain local and are not committed. The application fetches and verifies artifacts only after explicit consent.

Real quality fixtures are from scikit-image v0.19.3:

- `mirage/coffee.png`: Rachel Michetti, CC0; 466706 bytes, SHA-256 `cc02f8ca188b167c775a7101b5d767d1e71792cf762c33d6fa15a4599b5a8de7`.
- `mirage/astronaut.png`: NASA photograph of Eileen Collins, public domain; 791555 bytes, SHA-256 `88431cd9653ccd539741b555fb0a46b61558b301d4110412b5bc28b5e3ea6cb5`.

Licensing documentation: https://raw.githubusercontent.com/scikit-image/scikit-image/v0.19.3/skimage/data/_fetchers.py

Source images: https://github.com/scikit-image/scikit-image/tree/v0.19.3/skimage/data

No user photo was uploaded or used in upstream research. Probe requests are fulfilled entirely from local files in isolated Chrome. Measured WASM heap is not whole-browser peak memory. Results and limitations are in `../mirage-probe-*.json` and `../../docs/AI_RESEARCH.md`.

## Synthetic speech references

`gtcrn/noisy.wav`, `gtcrn/clean.f32` and `gtcrn/noisy.f32` are the fixed speech/noise inputs used by `scripts/check-gtcrn-output.py`. They contain no user recording. `scripts/check-gtcrn.mjs` records the generation recipe: local ffmpeg Flite `slt` speech at 48 kHz, one second of leading and two seconds of trailing silence, and seeded NumPy Gaussian noise (`92`, standard deviation `0.025`). The float32 mono reference arrays are retained independently of the application mixer/inference code. Flite uses the CMU permissive license: https://github.com/festvox/flite/blob/master/COPYING .
