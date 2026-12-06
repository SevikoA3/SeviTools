# SeviTools

A browser-local workbench for image, video, and audio editing, with optional user-triggered local AI. Built as a static React, TypeScript, and Vite PWA. Media processing and inference run on your device, not on an application server.

**Status: work in progress.** Choose Image, Video, or Audio in the sidebar to browse the dedicated tools. Four local AI integrations have limited fixture-based validation.

## Run locally

Use Node.js 20.19+ or 22.12+ (required by Vite 8).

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

## Tests

Run unit tests, type checks, and a production build with:

    npm test
    npm run typecheck
    npm run build

Browser tests require Python 3, ffmpeg, and Google Chrome. The default Chrome path is /usr/bin/google-chrome; set CHROME_PATH to use another installation.

AI browser specs download the pinned model files. Build first, then run the full browser suite or one spec:

    npm run build
    npm run test:browser
    npm run test:browser -- tests/browser/<spec>.spec.ts

## Standalone tools

- **Image:** crop by free selection, aspect ratio, or pixel coordinates. Resize by pixels, percentage, or presets, with crop-to-fill, padding, and stretch. Convert or compress individual PNG, JPEG, and WebP images, convert batches, clean JPEG EXIF/XMP location metadata, and extract a color palette.
- **Video:** trim a time range, convert a local MP4, extract a frame, build a contact sheet, or remove audio from an MP4 or WebM without re-encoding the primary video stream.
- **Audio:** trim, split, remove a section, join or mix multiple files, change volume, apply fades, shift pitch, normalize peaks, convert to WAV or available Ogg Opus, extract audio from MP4, and denoise speech with GTCRN. Extracted audio can go directly to Trim Audio.
- **Limits:** codec support is checked locally. The audio editing tools export 48 kHz stereo WAV by default. Remove Video Audio supports up to 180 seconds and 48 MiB of output. The image batch converter holds up to 20 files, 256 MiB of sources, and 128 MiB of results.

## Saved projects

- **Bookmarks:** `#image`, `#video`, and `#audio` open the original workspaces for local saved projects.
- **Images:** import PNG/JPEG/WebP; free position, resize, rotation, and flip; brightness/contrast/saturation/grayscale; numeric source crop and preset/custom aspect ratios; output format/quality; compare actual before/after images. Crop changes also set the output dimensions to the source-pixel crop dimensions.
- **Video:** local import with linked audio when available, live timeline scrubbing, trim/split, reverse, unlink/edit audio independently, extract the current playhead frame, compose, and export locally. Select a video clip and choose **Edit → Reverse video** to reverse its current source range and any linked audio. Unlinked audio stays unchanged. Reverse creates a local WebM copy at 30 fps with VP9/Opus, requires available local encoders and one free asset slot, and retains the original for Undo. Limits: 180 seconds, 2,073,600 pixels, 48 MiB encoded output, and the shared decoded-audio budget. Re-encoding may change quality; repeated reversal is not lossless. Speed change, GIF conversion, frame batches, and a dedicated merge flow are not implemented yet.
- **Audio:** multitrack timeline, offset, trim/split, gain/mute/fades, tempo-preserving pitch, a shared preview clock, and mixed export.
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
