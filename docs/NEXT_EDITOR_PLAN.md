# Next editor polish

Deferred by the user while the timeline/waveform fixes are being finished:

- Replace the oversized outer focus outline around timeline clips with a less intrusive keyboard focus treatment. The current global `:focus-visible` rule uses a 2px outline with a 3px offset; it is authored application CSS, not just browser-default styling. Keep the linked selection border and preserve a clear keyboard focus indicator. Do not change this treatment in the current waveform slice.
- Reproduce the reported state after cutting and moving a linked pair. Verify pointer and keyboard focus independently in light/dark themes, including a split pair after unlinking.
