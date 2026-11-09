# GTCRN speech enhancement, local browser runtime

Source: [k2-fsa/wasm-speech-enhancement-gtcrn](https://huggingface.co/spaces/k2-fsa/wasm-speech-enhancement-gtcrn/tree/bf9de490157027752f0cd94eb8d697c4b0eb4641), pinned revision `bf9de490157027752f0cd94eb8d697c4b0eb4641`. Four runtime/data files total **13,265,624 bytes**. Exact per-file byte counts, SHA-256 values, and direct source URLs are in `src/ai/gtcrn-manifest.ts` in the app source. Downloads require an explicit user action, use HTTPS, and are verified and stored separately from the app shell. Hugging Face artifact files may redirect to its CDN. No user media is uploaded; inference is local.

The actual sherpa-onnx WASM speech enhancement runtime processes mono PCM locally in a disposable Worker. Source stereo is averaged to mono; the runtime resamples to 16 kHz with its filtered resampler. This is speech denoising, not vocal/music separation and not full-band music restoration. A 180-second source limit still applies. Processing the full source preserves source-time coordinates. Download and audition use the selected trim; applying uses the full processed source, preserving in/out, timeline offset, gain, mute, fades, track and links. Original media and Undo remain available.

## Licenses

- sherpa-onnx: Apache-2.0, `SHERPA-LICENSE`.
- GTCRN: MIT, Rong Xiaobin, `GTCRN-LICENSE`; the pinned hosting space also declares Apache-2.0 for its package.
- kaldi-native-fbank, kissfft, ONNX Runtime and bundled dependencies: accompanying `FBANK-LICENSE`, `KISSFFT-COPYING`, `KISSFFT-LICENSE`, `ORT-LICENSE`, `ORT-ThirdPartyNotices.txt`.
- The exact ONNX Runtime version embedded inside the upstream precompiled WASM has **not** been established. Included ORT notices are conservative supplementary notices, not proof that this binary was built from that version.

## Evidence and limitations

The browser test `tests/browser/gtcrn.spec.ts` uses a synthetic local speech/noise fixture, offline inference, independent Python SI-SDR/quiet-region/duration/lag checks, trim preservation, audition, Undo, cancellation and deletion. This is not a claim of performance on arbitrary speech, music, accents, devices, or physical phones. Source/model licensing audit and peak-memory/max-duration stress coverage remain part of the full project acceptance work.
