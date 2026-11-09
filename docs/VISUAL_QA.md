# QA visual SeviTools

User-reported bug reference: `../validation/reported-toolbar.png`, November 7, 2026.

The QA workflow follows the personal `evidence-based-ui-ux` 1.0.0 skill. Project context and design-system guidance still apply. Distinguish findings from risks and classify them as BLOCKER / MAJOR / MINOR. Global installation details: `GLOBAL_UI_UX_SKILL.md`.

## Finding from the user screenshot

The transport toolbar has no shared vertical alignment: Play, the Playhead label, numeric field, and slider use different intrinsic heights. Their baselines and spacing appear inconsistent. The native slider also uses browser-default styling rather than the application's token recipe. Review the ruler and playhead below it together with the toolbar, not as an isolated element.

Target improvements:

- Use one toolbar grid for Play/Pause, label + timecode, and seek. Align the main controls to a shared baseline/bottom edge; labels must not shift buttons unpredictably.
- Control and touch-target height is at least 44px; use consistent 8/12/16px gaps. Keep the native range control accessible and apply matching track/thumb tokens in light and dark themes.
- Always use IBM Plex Mono for numbers/timecode and IBM Plex Sans for UI labels. Show seconds units and do not clip values.
- In the empty state, disable **both** Play and seek/timecode with a clear message. Do not make the slider appear active when no media is loaded.
- The ruler, playhead, and clips share one timeline origin. Per the user's correction, track headers/labels/controls are **not sticky** and scroll horizontally and vertically with the timeline.
- Do not hide Save on phones. Preserve desktop functionality in every editor.

## Real-browser inspection procedure

1. Build production and open `/`, `/#image`, `/#video`, `/#audio`, `/#local`, and `/#ai`.
2. Test 1440×900, 1280×800, 768×1024, 390×844, and 320×720 viewports. Phone-sized viewports are **emulated**, not physical-device benchmarks.
3. Check light and dark themes, 100% and 200% browser zoom, reduced motion, keyboard, and touch/pointer input.
4. Capture screenshots for empty, post-import, selected/unselected media, playing/paused/seeking, Edit/Export inspector, compare dialog, snapping on/off, codec error, progress/cancel, and offline states.
5. Inspect screenshots visually. DOM tests alone do not prove visual quality.
6. Check geometry: no page overflow, touch targets ≥44px, toolbar alignment ≤1 CSS px, consistent preview/handle ratios, and no bottom panel covering the timeline.
7. Check keyboard focus rings and tab order, radio/tab/toolbar arrows, dialog Escape and focus return, and numeric input that does not jump while typing.
8. Check light/dark and disabled-state contrast. Error/snap status must include text, not rely on color alone.

## Completion gates

- [ ] Fix the reference toolbar screenshot issue in light/dark and phone/desktop layouts. Light alignment was tested; the dark transport matrix is incomplete.
- [ ] Save catalog and editor screenshots in `validation/` and review them manually.
- [ ] Do not hide functional controls on phones.
- [ ] Do not expose unavailable AI/codec features as active actions.
- [ ] No media, filename, or project data is sent during network inspection.
- [ ] Repeat checks after the latest CSS/component changes.

Record results and exceptions in `VALIDATION.md`. AI cold/warm/peak memory cannot be checked off until real model inference runs.

## Evidence from the November 7, 2026 batch

- `tests/browser/ui-qa.spec.ts` checks the bottom alignment of Play and the Playhead input within 1 CSS px at 1440, 768, 390, and 320px viewports; empty controls are disabled and the tested image/video pages have no page overflow.
- Screenshots wait for preview pixels to render, not just import metadata. `validation/qa-video-1440-light.png`, `qa-video-390-light.png`, `qa-image-320-light.png`, `qa-compare-dark.png`, and `qa-image-dark-320.png` are layout evidence, not physical-device evidence.
- The comparison dialog previously failed to contain focus. Native modal behavior, Tab/Shift+Tab wrapping, Escape, editor shortcut isolation, and focus return are now tested.
- A 200% root font size is **not** a substitute for browser zoom because many components use px. That experiment is not treated as zoom evidence; 200% browser zoom and screen-reader testing remain undone.
