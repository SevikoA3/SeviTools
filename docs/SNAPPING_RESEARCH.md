# Snapping: SeviTools References and Decisions

Product documentation reviewed directly during this implementation:

1. [Adobe Photoshop: Position elements with snapping](https://helpx.adobe.com/photoshop/desktop/create-masks/layer-masks/position-elements-with-snapping.html): snap near a target (around 8 pixels), a global toggle, a temporary drag override, separate targets, and numeric fields for placement without snapping.
2. [Adobe Premiere: Activate snapping](https://helpx.adobe.com/premiere/desktop/edit-projects/change-clip-sequence/snap-clips.html): an active magnet icon, the S shortcut, clip edges approaching other clips/playhead/markers, and vertical guide feedback.
3. [Figma: Adjust alignment, rotation, position, and dimensions](https://help.figma.com/hc/en-us/articles/360039956914-Adjust-alignment-rotation-position-and-dimensions): Snap to objects aligns object centers and outer points, with visual guides, a preference toggle, and Control as a temporary override. Snap to geometry is specific to vector editing, not a term for all object snapping.

These are behavior references, not evidence that one threshold fits every product. No usability benchmark or claim about vendors' internal implementations is made.

## Chosen adaptation

- One Magnet toggle controls the canvas and timeline, with the S shortcut and a local preference. Off means no snapping or snap guides. Shift remains the user-requested constraint (ratio + center anchor while resizing, one axis while moving, 15° while rotating), not a hidden way to enable the magnet.
- The canvas uses a **6 CSS px** radius, reduced from the earlier 8px threshold. The timeline remains at 8 CSS px so edit points are easy to reach. These are product choices, not universal standards. Both convert from the actual viewport, including preview/timeline zoom.
- Only nearby targets are considered; there is no hidden pixel grid, force-fill, or numeric-field modification. Targets include canvas edges/center and active visual objects, clip/playhead time boundaries, and contact between a rotated media edge and a frame corner.
- Constrained resize correction must be close in the **actual distance the handle moves**, not just along one axis. Contact with a rotated edge must not change the angle, anchor, or ratio.
- Choose the nearest correction and release it when the pointer leaves the radius. There is no long latch that makes the magnet feel sticky. Alt remains the temporary override for SeviTools shortcut compatibility; vendor modifiers are not copied blindly.
- Show guides only when the position actually reaches a target. Rotated-media contact uses a line on the actual edge and a point at the frame corner, not a bounding-box claim.
- “Frame covered by media” is a geometric test that all four frame corners lie inside the media rectangle, **not** a check of the file's internal alpha. Transparent source pixels remain transparent.
- One undo transaction per drag. Cancel/Escape restores the transform. Shift-move must not be magnetically shifted along its locked axis.

## Evidence and limits

Geometry tests are in `tests/resize.test.ts` and `tests/snapping.test.ts`; browser coverage is in `tests/browser/preview-controls.spec.ts` and earlier magnet tests. Actual results, screenshots, and untested risks are recorded in `validation/` and `VALIDATION.md`. Do not treat this decision document as test evidence.
