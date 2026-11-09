# SeviTools feature gap audit

Date: 2026-11-08. This is an audit, not a completion claim. It compares the latest user-provided Image/Video/Audio scope with current source, browser tests, `docs/FEATURE_MATRIX.md`, and `VALIDATION.md`.

Status meanings: **Implemented** means user behavior exists with direct evidence. **Partial** means a related primitive exists but the requested workflow or acceptance evidence is incomplete. **Missing** means there is no end-to-end feature. **Blocked** records an unresolved policy, provenance, or technical gate. The latest list reopens automatic subtitles, manual subtitles, audio transcription, and subtitle generation; these are requested but missing and feasibility-gated. YouTube remains blocked.

## Already implemented in the original plan

- Browser-local React/TypeScript/Vite PWA shell for image, video, and audio; Argent Machined tokens, local fonts, light/dark preference, responsive editor shell.
- Local project state, nondestructive clip instructions, undo/redo, save/restore and unsaved-change protection for tested paths.
- Local PNG/JPEG/WebP import and codec-gated export; transparent/color background; original-source byte copy when safe.
- Free move, arbitrary rotation, eight resize handles, numeric transform fields, ratio lock, center-anchored Shift resize, numeric source crop rectangle, actual before/after comparison, image horizontal/vertical flip, and image brightness/contrast/saturation/grayscale controls through shared preview/export rendering.
- Video import, preview/playback/seek, trim/split, transform, frame extraction at playhead, codec-gated export.
- Linked video/audio clips, local audio import, multitrack movement, trim/split, overlap, gain, mute, fades, unlink/delete without deleting video, linked track movement, add-track buttons and drag-created tracks.
- Audio waveform/clock, trim/split, mixing, gain/mute/fade, WAV and codec-gated compressed export.
- Local Mirage image/frame description, SelfieSegmenter human background removal, BiRefNet 512 CPU/WASM general background removal, and GTCRN speech denoise. All are limited and device/model claims remain scoped.
- Worker audio decode, export Worker, OPFS streaming path, codec checks and cancellation for tested scenarios.

## Missing or partial features from the original plan

### Image

| Feature                    | Status  | Gap                                                                                                                                                                                                                                                                                                               |
| -------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Compressor                 | Partial | Quality exists; no output-size estimate, target-size mode or batch queue.                                                                                                                                                                                                                                         |
| Converter                  | Partial | One-file PNG/JPEG/WebP; no batch queue/per-file results.                                                                                                                                                                                                                                                          |
| Resize                     | Partial | Pixel size exists; percentage and social presets missing.                                                                                                                                                                                                                                                         |
| Crop                       | Partial | Numeric crop exists; free drag crop and aspect-ratio presets missing.                                                                                                                                                                                                                                             |
| Rotate/flip                | Partial | Arbitrary rotation and image horizontal/vertical flip now exist in shared Canvas preview/export state; video flip remains missing. Pixel export, undo/redo, local save/restore and source-copy bypass are covered by `tests/browser/image-flip.spec.ts`.                                                          |
| Adjustments                | Partial | Brightness, contrast, saturation, and grayscale are stored per clip and use shared preview/export rendering; an independent four-quadrant pixel test covers preview/export agreement, undo/redo, save/restore, and source-copy bypass. Sharpen remains missing. Other browser/device fidelity remains unverified. |
| Watermark/text/logo        | Missing | No editable text or logo overlay pipeline.                                                                                                                                                                                                                                                                        |
| Blur/redact                | Missing | No region selection, blur/pixelation or redaction export.                                                                                                                                                                                                                                                         |
| Metadata viewer/remover    | Missing | No EXIF/GPS inspection or removal workflow.                                                                                                                                                                                                                                                                       |
| Collage/image grid         | Missing | No multi-image composition or grid split/export.                                                                                                                                                                                                                                                                  |
| OCR/image-to-text          | Missing | No OCR runtime or result/export UI.                                                                                                                                                                                                                                                                               |
| Image description/alt text | Partial | Mirage generates local descriptions but does not provide a verified/editable alt-text workflow; English output is expected.                                                                                                                                                                                       |
| Object inspector           | Partial | Mirage can propose boxes/labels on an image or current frame; editable, reliable object attributes are missing.                                                                                                                                                                                                   |
| Background replacement     | Partial | Basic output color exists; no mask-preserving color/gradient/image replacement editor.                                                                                                                                                                                                                            |
| Selectable object cutout   | Missing | Mirage boxes are proposals, not selectable masks/cutouts.                                                                                                                                                                                                                                                         |
| AI upscale / Real-ESRGAN   | Blocked | Requires provenance/license, browser conversion, tiled seam oracle, cancellation and resource gates.                                                                                                                                                                                                              |
| Batch processing           | Missing | No sequential multi-file compression/conversion/resize/metadata queue; phone processing must be sequential.                                                                                                                                                                                                       |

### Video

| Feature                         | Status  | Gap                                                                                                                                                                                            |
| ------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editor/trimmer                  | Partial | Core works; broader codec/source-limit and independent output acceptance remains.                                                                                                              |
| Compressor                      | Partial | Bitrate exists; no target-size estimator, dedicated flow or resolution presets.                                                                                                                |
| Converter                       | Partial | MP4/WebM codec-gated paths; broader formats remain browser-dependent.                                                                                                                          |
| Resizer                         | Partial | Arbitrary dimensions exist; named/preset sizes missing.                                                                                                                                        |
| Crop/rotate/flip                | Partial | Numeric crop and arbitrary rotation exist; interactive crop and video flip are missing. Image horizontal/vertical flips are implemented and tested.                                            |
| Remove original audio           | Partial | Unlink/delete/mute works; no direct one-action remove-source-audio control.                                                                                                                    |
| Extract audio                   | Missing | No standalone audio extraction/download workflow.                                                                                                                                              |
| Clip speed                      | Missing | No speed parameter, retimed preview, audio policy or export.                                                                                                                                   |
| Merge videos                    | Partial | Multiple clips coexist; no dedicated merge flow/output oracle.                                                                                                                                 |
| Video/GIF conversion            | Missing | No GIF pipeline, caps or tests.                                                                                                                                                                |
| Frame and thumbnail extraction  | Partial | One playhead frame works; batch timestamps/thumbnails are missing.                                                                                                                             |
| Mirage video inspection         | Partial | Current frame only; no tracking/all-frame analysis.                                                                                                                                            |
| YouTube downloader              | Blocked | Deferred by privacy/compliance/browser-origin constraints; no scraper, proxy, backend or bypass.                                                                                               |
| Automatic video subtitles       | Missing | Requested in latest scope. Local model, language support (including Indonesian), sampled-frame handling, timestamp quality, and device/resource feasibility are unverified. No cloud fallback. |
| Manual subtitle editing/burning | Missing | Requested in latest scope. No SRT/VTT editor, preview, subtitle track, or burn workflow exists.                                                                                                |

### Audio

| Feature                       | Status  | Gap                                                                                                                                  |
| ----------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Converter                     | Partial | WAV/Ogg paths exist; no dedicated workflow or broad format matrix.                                                                   |
| Compressor                    | Partial | Ogg export exists; no bitrate/sample-rate/channel controls or size preview.                                                          |
| Cutter/splitter               | Partial | Core works; repeated/overlap/long-export acceptance remains.                                                                         |
| Merger                        | Partial | Mixing exists; dedicated flow and independent oracle coverage remain.                                                                |
| Volume/normalize              | Partial | Gain/mute exists; automatic peak/loudness normalization missing.                                                                     |
| Fade                          | Partial | Controls exist; broader independent export oracle coverage remains.                                                                  |
| Speed/pitch                   | Missing | No rate/pitch model, preview or export.                                                                                              |
| Recorder                      | Missing | No microphone permission, recording state, recovery or local asset lifecycle.                                                        |
| Silence detection/removal     | Missing | No detection, non-destructive gaps, preview or export.                                                                               |
| Noise reduction               | Partial | GTCRN is speech/16 kHz only, not full-band restoration or vocal separation.                                                          |
| Audio transcription           | Missing | Requested in latest scope. No local speech model/workflow exists; Indonesian support and quality are unvalidated. No cloud fallback. |
| Subtitle generation (SRT/VTT) | Missing | Requested in latest scope. No transcript-to-subtitle workflow exists; language/timestamp accuracy is unvalidated. No cloud fallback. |
| Vocal/stem separation         | Blocked | Experimental request only. No reviewed local model, license/provenance, independent quality or resource validation.                  |

## Acceptance/release gaps

- Real phone, screen reader, Firefox/Safari, 200% browser zoom/reflow, forced colors and full-state contrast remain unverified.
- Physical touch usability is unverified. Fit transform targets are 24×24 CSS px to avoid overlap and meet WCAG AA minimum target size, not the preferred 44px touch target.
- Full codec/heaviest-input matrix, fresh-process peak memory, quota/crash, cross-tab/corruption and full network audit remain open.
- Independent export oracles for every gain/mute/fade/linked/pixel-stacking combination remain open.
- AI diverse-image quality, cold/warm/peak-memory and broader failure matrix remain open. Real-ESRGAN stays blocked.

## Prioritized backlog

### P0: preserve foundations

1. Keep catalog/matrix honest; do not expose unimplemented cards.
2. Preserve the preview-zoom clipping regression as related controls evolve; the current 320/390/768/1440px cases and full regression are verified.
3. Add missing independent oracles for existing timeline/export behavior.
4. Keep YouTube blocked. Keep subtitles/transcription marked missing until local model, Indonesian language, quality, resource, and device gates have been validated.

### P1: deterministic editor features

1. Finish image adjustments by adding sharpen with a local pixel-kernel path and independent edge-quality/performance checks.
2. Interactive crop with aspect-ratio presets.
3. Video horizontal/vertical flip.
4. Direct remove-source-audio action for video.
5. Percentage resize and named output presets.

### P2: practical local workflows

1. Export size estimate/target guidance where meaningful.
2. Sequential batch image compression/conversion/resize/metadata removal.
3. Standalone extract-audio-from-video.
4. Dedicated merge workflow plus independent oracle.
5. Audio normalization.
6. Video speed with explicit audio policy and deterministic export.

### P3: larger tools

Watermark/text/logo, blur/redact, metadata, collage/grid, background replacement, object cutout, recorder, silence removal, audio speed/pitch, GIF conversion and OCR.

## Current bounded implementation slice

The current slice implements brightness, contrast, saturation, and grayscale per image clip using shared Canvas composition for preview and export. A generated independent four-color fixture checks representative values, preview/export pixels, undo/redo, local save/restore, and byte-copy bypass. Sharpen remains missing because the current Canvas filter path does not provide a sharpen operation; it needs a separate local pixel-kernel implementation with edge-quality and performance validation.
