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

Open `http://127.0.0.1:4174`. No public deployment is performed. `dist/` is a static build, not a processing server. The service worker requires a secure context (HTTPS or localhost). WebCodecs, Canvas, Web Audio, Workers, OPFS, codecs, and formats depend on browser support. Export options are gated by runtime codec checks.

## Netlify and source-only Git scope

The included `netlify.toml` sets Node.js 24, runs `npm run build`, and publishes `dist/`. No backend or secret environment variables are required. In Netlify, import the private `SevikoA3/SeviTools` GitHub repository and deploy the `main` branch. Netlify will build and publish on subsequent pushes. HTTPS is required for service-worker features.

### Use `tools.seviko.my.id`

If Cloudflare manages DNS for `seviko.my.id`, point this subdomain directly to Netlify. A Netlify-hosted site does **not** need a Cloudflare Tunnel route to `localhost`; keep Tunnel routes for services that actually run on your machine.

1. In the Netlify project, open **Domain management → Production domains → Add a domain**, then add `tools.seviko.my.id`.
2. Netlify will display the DNS target for this domain. Copy the exact target shown for your site. For a standard Netlify site this is its unique `<site-name>.netlify.app` hostname.
3. In Cloudflare, open **seviko.my.id → DNS → Records** and add a record:

   | Type  | Name    | Target                                                        | Proxy status              |
   | ----- | ------- | ------------------------------------------------------------- | ------------------------- |
   | CNAME | `tools` | The target Netlify showed (usually `<site-name>.netlify.app`) | **DNS only** (gray cloud) |

   Remove or replace any existing `tools` record that conflicts. Do not use the Tunnel's `<UUID>.cfargotunnel.com` target for this site.

4. Wait for DNS propagation, then check the custom-domain status in Netlify. Let Netlify provision HTTPS before opening `https://tools.seviko.my.id`.

Leave the record **DNS only** for the simplest supported setup: Cloudflare manages DNS and Netlify serves the site and certificate. Netlify recommends avoiding another CDN proxy in front of its CDN. Leave unrelated Tunnel routes, nameservers and DNS/email records unchanged. See [Netlify's external DNS guide](https://docs.netlify.com/manage/domains/configure-domains/configure-external-dns/) and [Cloudflare's subdomain DNS guide](https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-subdomain/).

If Netlify shows a different or pending DNS target, follow the value and verification guidance in the Netlify domain panel rather than guessing. DNS edits and domain ownership are not performed by this README.

The build copies local fonts, third-party notices, model attribution, and license texts, but excludes locally downloaded model/runtime binaries. Optional model downloads use pinned public HTTPS sources after a user action; those hosts see normal download connection metadata, not media or project contents. Availability depends on the upstream hosts. After a verified download, inference can run offline until browser storage is cleared or evicted.

Git excludes dependencies, builds, model/runtime downloads, generated exports, screenshots and local research/cache files. Small test inputs remain versioned so a fresh checkout can run the documented checks. The only versioned Markdown files are this root README, `THIRD_PARTY_NOTICES.md` (required by the build), and the four `public/models/{birefnet,gtcrn,mirage,selfie}/README.md` attribution files linked by the UI and copied to `dist/models/`. Agent instructions, design documents, research notes and validation reports remain local and are not restored to GitHub. These required files stay in Markdown format.

## Current editor foundation

- **Images:** import PNG/JPEG/WebP; free position, resize, rotation, and flip; brightness/contrast/saturation/grayscale; numeric source crop and preset/custom aspect ratios; output format/quality; compare actual before/after images. Crop changes also set the output dimensions to the source-pixel crop dimensions. Direct-manipulation crop handles, sharpen, metadata tools, collage/grid, OCR, watermark, and redact/blur tools are not implemented yet.
- **Image compressor:** its own page with actual encoded-size measurement, quality or target-size mode, proportional output dimensions, and download of the exact measured bytes. PNG has fixed lossless encoding; JPEG/WebP target searches do not automatically resize or change formats. A target is not guaranteed, and encoded output may be larger than the source.
- **Batch Image Converter:** its own page for sequential PNG/JPEG/WebP conversion, separate results/downloads, cancel/retry, and failure recovery. Original dimensions are preserved. The queue holds up to 20 files/256 MiB of sources and 128 MiB of encoded results. Batch compression-to-target, resize, and metadata workflows remain incomplete.
- **Video:** local import with linked audio when available, seek, trim/split, unlink/edit audio independently, extract the current playhead frame, compose, and export locally. Dedicated audio extraction, speed change, GIF conversion, frame batches, and a dedicated merge flow are not implemented yet.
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

Downloads are user-triggered, pinned to public HTTPS artifact URLs, hash-checked, separate from the application shell, and removable. Attribution and license files are copied to the build; model/runtime binaries are not committed or precached. The integrations have limited fixture-based validation, not a guarantee for every image, voice, device, or browser. See [third-party notices](THIRD_PARTY_NOTICES.md) and the provenance and limits for [Mirage](public/models/mirage/README.md), [SelfieSegmenter](public/models/selfie/README.md), [BiRefNet](public/models/birefnet/README.md), and [GTCRN](public/models/gtcrn/README.md).

Blocked experiments are hidden from the public catalog and AI status page; their reasons remain in the internal feature registry. Real-ESRGAN upscaling and stem separation are not implemented. YouTube downloading has no established compliant browser-local route; no server/proxy or bypass is added. **Audio transcription, subtitle generation, and automatic video subtitles are requested but not implemented.** A fully local runtime, language/timestamp quality, model provenance, and resource limits must be validated before exposing them.

Initial safeguards: 256 MiB per file, 16 megapixels per image, 180 seconds per source, 96 MiB total decoded PCM, 12 assets, and 24 clips. **These are guardrails, not proof that every worst-case combination runs smoothly on all hardware.** Keep original files and inspect exports before relying on them.

## Checks

```sh
npm run typecheck
npm test
npm run build
npm run test:browser
```

Browser tests use Google Chrome at `/usr/bin/google-chrome`. Set `CHROME_PATH` if it is elsewhere. Tests use a production preview on port 4174. Small source fixtures and independent AI references are included. `npm run test:browser` prepares missing 180-second synthetic WAV inputs with ffmpeg without replacing existing files. Tests require Python, NumPy, Pillow, ffmpeg and ffprobe. AI browser tests require internet access for the explicit pinned model downloads; they then switch offline for inference. Browser export outputs are ignored locally.

To smoke-test a development server on port 5173:

```sh
npm run test:dev
# For another port:
DEV_URL=http://127.0.0.1:4173 npm run test:dev
```

### If development says Timeline is not exported

The source exports `Timeline` by name. A development transform was once cached as empty while a file was being written. The watcher now waits for stable writes. Reload the tab after applying the fix. If the server has not loaded the updated configuration, stop and restart `npm run dev`. Do not delete browser data or saved projects. The error boundary offers recovery for a failed lazy editor, but unsaved edits are not guaranteed to recover.

Independent output checks (require Python, NumPy, Pillow, ffmpeg, and ffprobe):

```sh
python3 scripts/check-fixtures.py
python3 scripts/check-audio-overlap.py
python3 scripts/check-audio-overlap.py --video
```

`node scripts/measure-resources.mjs` uses the preview on port 4175 (or `RESOURCE_URL`) and a fresh Chrome process per scenario. Combined RSS is not an exact peak-memory measurement or a phone benchmark. `scripts/check-mirage.mjs` is an isolated probe of pinned files in `validation/models/mirage/`, not a replacement for editor integration tests.

Screenshots and validation reports remain local under `validation/` and are not tracked in GitHub. Small AI reference inputs are included for reproducible checks; their attribution is in [third-party notices](THIRD_PARTY_NOTICES.md#validation-fixtures). Automated tests do not replace manual accessibility review, screen-reader testing, browser zoom checks, or tests on physical phones.

## Licenses

- Application source is [MIT](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) and the model provenance READMEs under `public/models/`; dependency/font license texts are copied into `dist/licenses/` during build.
