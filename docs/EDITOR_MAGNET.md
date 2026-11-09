# Magnet / snapping while editing

Additional user request, November 7, 2026. Applies to **images, video, and audio**. This is an editing alignment aid, not a cursor magnet or decoration.

## Expected behavior and acceptance criteria

- The **Magnet** toggle is icon-only, as requested, with a tooltip, accessible name, and `aria-pressed`. It is available on desktop and phones. The preference is stored locally. The `S` shortcut is inactive while focus is in an input, select, or dialog. It must not override text-entry shortcuts.
- Enabled by default. Hold `Alt` during a drag to temporarily bypass snapping. On phones, use the same toggle without modifier keys.
- Snap distance is **6 CSS px on the canvas / 8 CSS px on the timeline**, converted to project pixels or timeline seconds from the actual viewport, including zoom. The nearest target wins. Constrained resize is limited by the actual handle movement so it does not jump far along the other axis. See `SNAPPING_RESEARCH.md` for rationale.
- Numeric fields remain precise and are not forced to snap. Each drag creates one undo step, not one per pointer movement. Pointer cancel discards the temporary change.
- Snapping changes the nondestructive instructions used by preview and export. It is not CSS-only alignment.

### Image and video composition

- Moving media aligns the rotated bounding box's left/center/right and top/center/bottom edges to the canvas.
- Media can align to the bounds/center of other visual objects in the same frame. Objects inactive at the playhead are not snap targets.
- Resize handles snap the dragged edge to the canvas or other objects. Aspect-ratio lock remains enforced. Rotation stays free; angle snapping applies only near 15° increments, within 3°.
- `Shift` + resize preserves the ratio **and the center anchor**. Without Shift, the opposite side/corner remains anchored. Numeric edits are not forced to snap. Shift is an explicit constraint and still works when Magnet is off.
- During rotated resize, the actual media edge can snap to a frame corner within the same radius. Guides show the edge and contact point. Coverage is checked using the four frame corners in media-local space. It does not force a fill or inspect alpha inside the source image.
- Preview zoom ranges from 10–400% relative to fit, with minus/plus/reset-to-100% controls. It does not change project coordinates or export dimensions. Zoom out to see handles outside the frame; zoom in uses local scrolling.
- Show a 1px cobalt guide and target label only when snapping actually occurs. Hide them after the drag ends or is canceled. Color is not the only indicator.

### Video and audio timeline

- Dragging clips snaps their start/end to `0`, the playhead, and the start/end of other clips across video/audio tracks.
- Linked tracks move, trim, and split together. Selecting either partner highlights both. After a split, each left/right pair has its own link and selection. Do not use a linked partner as its own snap target. After unlinking, each clip is independent and highlights separately.
- Overlap remains allowed. Magnet does not enable ripple editing, move/delete other clips, or change gain/fades.
- Trimming uses valid source in/out boundaries; snap the edge to the playhead/clip boundary. Ctrl/Cmd+B and the inspector Split action cut exactly at the playhead. C selects Razor, which cuts exactly at the pressed clip position; V returns to Selection for moving and trimming. These shortcuts do not run in inputs or dialogs. Cut boundaries and clip limits do not add a no-op history entry.
- Show a target line and timecode during the drag. Horizontal scrolling and zoom must work on phones.
- Drag the ruler or the playhead head to seek, independently of the active tool. Shift-drag or middle-drag the ruler to pan without seeking. The native bottom scrollbar and horizontal wheel/touch scrolling remain available. Keyboard users can edit the timecode or use the playhead slider's arrows and Home/End. Scrubbing pauses playback rather than starting overlapping playback operations.
- Timeline waveforms use each clip's current source in/out range, including live trim, repeated cuts, and undo. Their envelope follows the measured on-screen width, around one peak per CSS pixel, rather than stretching a fixed set of large bars at high zoom. Peaks include both source channels and do not skip brief transients. The assets and audio preview retain the full-source overview.
- Empty timelines retain their track rows without a centered empty-state message or extra padding-induced scrollbar.
- Local file drops use the pointer time and compatible lane, including current zoom/scroll. Start time snaps to zero, playhead, or clip edges within 8 CSS px unless Alt bypasses it. An insertion line/time/track badge previews the destination. Multiple files import sequentially; linked video audio shares the start and numbered partner track. Overlap is allowed without replacing clips or ripple editing. Files that would exceed 180 seconds are rejected without silent trimming. Drops are ignored while busy; picker/preview import remains an alternative.

The interaction split follows [Adobe's timeline navigation documentation](https://helpx.adobe.com/premiere/desktop/edit-projects/change-clip-sequence/navigation-controls-in-the-timeline.html): dragging a playhead seeks, whereas dragging a scroll bar pans without changing current time. This is not a claim of full Premiere feature or shortcut parity.

## Acceptance checklist

- [ ] Toggle, shortcut, stored preference on desktop and phone.
- [ ] Canvas: left/center/right, top/center/bottom, other objects, 13.7° rotation.
- [ ] Timeline: audio source at 5s, voiceover at 12s, both edges, overlap and linked pair.
- [ ] 8px tolerance remains consistent at minimum/maximum zoom; no snap outside tolerance.
- [ ] Alt bypass, toggle off, numeric precision, pointer cancel, undo/redo.
- [ ] Preview and exported output use the same position/timing.

Implementation status and test evidence are tracked in `FEATURE_MATRIX.md`; this specification alone is not evidence of completion.
