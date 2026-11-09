# SeviTools · Argent Machined, media edition

Adapted from https://freedesignmd.com/system/argent-machined.md (MIT, freedesignmd / Tammo Elsner). The product is a local media workbench, not a CAD demo.

## Visual rules

Light is the default. A saved `.dark` choice overrides it. Cool neutral surfaces, 1px rules, 2px controls, 3px panels, and cobalt only for actions, focus and selection. No hero, metallic texture, grid wallpaper, sheen, glow, fake statistics, looping/decorative motion or custom cursor. Media is the visual focus.

Motion is restrained and tied to input feedback: short spring easing may acknowledge a press or selected control, cards may lift slightly on hover, and dialogs may enter briefly. Never animate media geometry, timeline clips, or transform handles. Reduced-motion preferences remove transitions and animations.

| Token              | Light              | Dark                  |
| ------------------ | ------------------ | --------------------- |
| background         | #eef0f3            | #0f1216               |
| foreground         | #11151a            | #e9edf2               |
| card               | #f9fafb            | #161a20               |
| muted              | #e2e5ea            | #1f242c               |
| muted-foreground   | #4d5663            | #9aa5b4               |
| primary / ring     | #0b57d0            | #6ea2ff / #8ab4ff     |
| primary-foreground | #ffffff            | #06101f               |
| accent             | #dbe7fb            | #17284a               |
| accent-foreground  | #0a3d91            | #cfe0ff               |
| border             | rgba(17,21,26,.14) | rgba(255,255,255,.10) |
| input              | rgba(17,21,26,.30) | rgba(255,255,255,.18) |
| destructive        | #b3261e            | #ff8077               |
| success            | #1b7a46            | #55d28a               |

`src/styles.css` is the executable token source. All component colors inherit these semantic variables. Spacing is 4, 8, 12, 16, 24, 32, 48, 64px. Font assets are bundled locally with OFL notices: Space Grotesk 500/600 headings, IBM Plex Sans 400/500/600 UI, IBM Plex Mono 400/500 dimensions and timecode. Body 15px/1.6, small 13px/1.5, mono 13px, heading 29–42px. Content max-width 1200px.

## Layout and interaction

Catalog: compact sidebar, visible search, category tabs and uniform cards with real editor destinations. Desktop editor: assets, central canvas, inspector, timeline. Below 860px: compact top navigation, canvas first, contextual controls, bottom inspector and a horizontally scrollable/zoomable timeline. Nothing is removed from the editor on mobile.

Controls have minimum 44px hit areas. Keyboard focus is a 2px cobalt outline with 3px offset. Tab/radio/toolbar arrows and Home/End use roving focus. Inputs keep native keyboard behavior. Status includes words and an icon, never just color. Reduced motion disables transitions. No hover-only critical controls.

Video/audio desktop keeps preview and inspector beside each other and timeline below within the workspace height. Inspector scrolls independently at preview height. The timeline separator supports pointer dragging and keyboard Up/Down/Home/End, with a 128px minimum track viewport and a viewport-dependent maximum that reserves preview space. Track headings and track controls scroll with their content, not sticky. V1/V2 stack upward and A1/A2 downward; multiple clips share a track. Narrow layouts put preview and timeline before inspector/assets.

Image/video preview has view-only zoom controls (10–400% of fit, reset 100%). Zoom out exposes off-frame transform handles; zoom in uses local scrolling. Shift-resize preserves ratio about the media center, while the persistent ratio switch alone retains the opposite anchor. Magnet is icon-only with tooltip and pressed state. See `docs/SNAPPING_RESEARCH.md` for proximity, bypass and tilted edge/corner behavior.

## Source adaptations

The following source files were retrieved from `https://freedesignmd.com/r/<slug>.json` on 2026-11-07. `src/ui/primitives.tsx` contains the reduced, typed media adaptations, without demo data, images, gradients or animation code:

- **App Sidebar Nav**: compact labeled navigation and active state. Removed fintech workspaces, account totals, avatars and badges.
- **Search Command**: source subsequence fuzzy scoring, command shortcut and dialog keyboard behavior. Only real tools appear.
- **Icon Button Group**: toolbar semantics, labels, disabled states and arrow/Home/End focus.
- **Sliding Tabs**: selected underline and roving keyboard selection, with short color/border feedback rather than a spring-moving indicator.
- **Segmented Control**: radio-group semantics, arrow selection and selected surface, same tokens.
- **Button Core**: native button, busy/disabled states and local actions. Brief press feedback only, no fake success phase.
- **Settings Form**: RangeField, Switch and SelectField only. Native ranges/selects and labeled switch semantics; no energy demo/save bar.
- **Before / After Compare**: pointer capture and keyboard/native-range divider. Requires two actual, distinct image URLs. All synthetic retouching, CSS filters, clutter, dust, scan lines and demo assets removed.

## Coordinates

Project units are output pixels. Transform `x,y` are the unrotated top-left; free rotation is clockwise about the rectangle center. Crop is normalized source-space. Canvas composition is shared by preview, frame extraction and export. Preview may be scaled down to 960px, but never changes project coordinates. Touch drag uses pointer capture; numeric fields provide full precision and an accessible alternative to handles.
