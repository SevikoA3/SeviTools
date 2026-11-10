# SeviTools

A browser-local workbench for image, video, and audio editing, with optional user-triggered local AI. Built as a static React, TypeScript, and Vite PWA. Media processing and inference run on your device, not on an application server.

**Status: work in progress.** The editor foundation and four limited local AI integrations are available; many requested tools are still partial, missing, or blocked. Do not treat shared editor controls or catalog labels as proof that a standalone tool is finished.

## Run locally

Use a Node.js version supported by Vite 8. This development environment uses Node 24.

```sh
npm ci
npm run dev
```

The dev server binds to loopback only. To test a production build:

```sh
npm run build
npm run preview -- --port 4174 --strictPort
```

Open `http://127.0.0.1:4174`. `dist/` is a static build, not a processing server. The service worker requires a secure context (HTTPS or localhost). WebCodecs, Canvas, Web Audio, Workers, OPFS, codecs, and formats depend on browser support. Export options are gated by runtime codec checks.

## Current editor foundation

- **Images:** import PNG/JPEG/WebP; free position, resize, rotation, and flip; brightness/contrast/saturation/grayscale; numeric source crop and preset/custom aspect ratios; output format/quality; compare actual before/after images. Crop changes also set the output dimensions to the source-pixel crop dimensions. Direct-manipulation crop handles, sharpen, metadata tools, collage/grid, OCR, watermark, and redact/blur tools are not implemented yet.
- **Image compressor:** its own page with actual encoded-size measurement, quality or target-size mode, proportional output dimensions, and download of the exact measured bytes. PNG has fixed lossless encoding; JPEG/WebP target searches do not automatically resize or change formats. A target is not guaranteed, and encoded output may be larger than the source.
- **Batch Image Converter:** its own page for sequential PNG/JPEG/WebP conversion, separate results/downloads, cancel/retry, and failure recovery. Original dimensions are preserved. The queue holds up to 20 files/256 MiB of sources and 128 MiB of encoded results. Batch compression-to-target, resize, and metadata workflows remain incomplete.
- **Video:** local import with linked audio when available, live timeline scrubbing, trim/split, reverse, unlink/edit audio independently, extract the current playhead frame, compose, and export locally. Select a video clip and choose **Edit → Reverse video** to reverse its current source range and any linked audio. Unlinked audio stays unchanged. Reverse creates a local WebM copy at 30 fps with VP9/Opus, requires available local encoders and one free asset slot, and retains the original for Undo. Limits: 180 seconds, 2,073,600 pixels, 48 MiB encoded output, and the shared decoded-audio budget. Re-encoding may change quality; repeated reversal is not lossless. Speed change, GIF conversion, frame batches, and a dedicated merge flow are not implemented yet.
- **Video & audio converter:** a standalone tool in All tools for local MP4 input. Convert video or extract its primary audio, download the result, or optionally open it in the video/audio editor for trimming. Candidate containers are MP4, MOV, MKV, WebM, MPEG-TS, WAV, Ogg, M4A, AAC, MP3, and FLAC; only combinations with available local encoders appear. This is not universal format support. Input limits: 256 MiB, 180 seconds, and 2,073,600 pixels. Conversion re-encodes at 30 fps, with 48 kHz stereo audio when present. Each encoded result is capped at 48 MiB, not total browser memory. The editor may require explicitly choosing a different available export format after trimming a copy-only source container.
- **Audio:** multitrack timeline, offset, trim/split, gain/mute/fades, a shared preview clock, and mixed export. Recording, normalization, speed/pitch, silence tools, and dedicated conversion/compression/merge flows are not implemented yet.
- **Transform:** eight resize handles, numeric controls, and arbitrary rotation. Holding `Shift` while resizing constrains the ratio around the media center; the persistent ratio switch alone keeps the opposite anchor. Preview zoom is view-only.
- **Magnet:** persistent toggle, `S` shortcut outside inputs/dialogs, temporary `Alt` bypass, and alignment guides. Numeric edits are not forced to snap.
- **File drop:** image compressor accepts one source; batch conversion appends multiple files. Video/audio files can be dropped directly onto a compatible timeline lane at the pointer time, respecting zoom/scroll and magnet. Video retains linked source audio at the same start/track number. Multiple files are placed sequentially; overlap does not replace existing clips. Over-limit files are rejected without silent trimming. Import buttons and preview drop remain available.
- **Projects:** manual save/restore in IndexedDB. The saved project includes local source files; originals are not overwritten. There is one saved-project slot, not autosave or sync.
- **Export:** image/video output follows source format/dimensions by default where available. Unchanged visual sources can be copied without re-encoding. Edited exports require encoding; matching video bitrate does not guarantee losslessness. Unsupported formats are not silently substituted.
- **Resources:** PCM audio decoding uses a Worker. Export uses a Worker/OPFS with a bounded-memory fallback and service-worker streaming for large outputs. Cleanup uses cross-tab locks and does not delete active jobs.

## Local AI

The editor offers four integrations after explicit model download:

- **Mirage:** local image/current-video-frame descriptions and object proposals; predictions may be wrong and are not image edits or ground truth.
- **MediaPipe SelfieSegmenter:** human-only background removal; hair, fingers, occlusion, and difficult lighting can fail.
- **BiRefNet:** general background removal using a 512-pixel CPU/WASM path; fixture coverage is limited, and the model/runtime are large.
- **GTCRN:** speech denoising through a 16 kHz mono pipeline; not full-band music restoration or vocal separation.

Downloads are user-triggered, pinned to public HTTPS artifact URLs, hash-checked, separate from the application shell, and removable. Download hosts see normal connection metadata, not media or project contents. Availability depends on the upstream hosts. After a verified download, inference can run offline until browser storage is cleared or evicted. The integrations have limited fixture-based validation, not a guarantee for every image, voice, device, or browser. See [third-party notices](THIRD_PARTY_NOTICES.md) and the provenance and limits for [Mirage](public/models/mirage/README.md), [SelfieSegmenter](public/models/selfie/README.md), [BiRefNet](public/models/birefnet/README.md), and [GTCRN](public/models/gtcrn/README.md).

Blocked experiments are hidden from the public catalog and AI status page; their reasons remain in the internal feature registry. Real-ESRGAN upscaling and stem separation are not implemented. YouTube downloading has no established compliant browser-local route; no server/proxy or bypass is added. **Audio transcription, subtitle generation, and automatic video subtitles are requested but not implemented.** A fully local runtime, language/timestamp quality, model provenance, and resource limits must be validated before exposing them.

Initial safeguards: 256 MiB per file, 16 megapixels per image, 180 seconds per source, 96 MiB total decoded PCM, 12 assets, and 24 clips. **These are guardrails, not proof that every worst-case combination runs smoothly on all hardware.** Keep original files and inspect exports before relying on them.

## Licenses

Application source is [MIT](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) and the model provenance READMEs under `public/models/` for dependency and model attribution and licenses.
