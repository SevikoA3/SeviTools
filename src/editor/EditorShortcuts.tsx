import type { Kind } from "../core/project";

export function EditorShortcuts({ kind }: { kind: Kind }) {
  return (
    <section
      className="editor-shortcuts"
      aria-label="Editor keyboard shortcuts"
    >
      <h2>Keyboard shortcuts</h2>
      <p className="small">
        {kind === "audio" ? (
          <>
            Focus a waveform handle and use arrow keys for 0.01-second steps, or
            hold <kbd>Shift</kbd> for 0.1 seconds. <kbd>Home</kbd> and{" "}
            <kbd>End</kbd> reach the clip bounds. <kbd>Escape</kbd> cancels a
            range drag. Exact times, volume, and fades are available in Edit.
          </>
        ) : (
          <>
            Hold <kbd>Shift</kbd> while dragging a resize handle to preserve the
            ratio around the media center. Hold it while moving to constrain to
            one axis, or while rotating to snap to 15° increments. On mobile,
            use Lock aspect ratio and the numeric fields. Preview zoom does not
            change the export.
          </>
        )}
      </p>
      <details>
        <summary>All shortcuts · Ctrl on Windows/Linux, Cmd on macOS</summary>
        <dl>
          <div>
            <dt>
              <kbd>Ctrl/Cmd Z</kbd> / <kbd>Shift Z</kbd>
            </dt>
            <dd>Undo / redo (redo also works with Ctrl/Cmd Y).</dd>
          </div>
          <div>
            <dt>
              <kbd>Ctrl/Cmd S</kbd> / <kbd>O</kbd>
            </dt>
            <dd>Save the local project / import a file.</dd>
          </div>
          <div>
            <dt>
              <kbd>Ctrl/Cmd Shift E</kbd>
            </dt>
            <dd>Export using the current settings.</dd>
          </div>
          {kind !== "audio" ? (
            <>
              <div>
                <dt>
                  <kbd>S</kbd> / <kbd>R</kbd> / <kbd>Alt</kbd> + drag
                </dt>
                <dd>
                  Toggle magnet / lock aspect ratio / temporarily bypass magnet.
                </dd>
              </div>
            </>
          ) : (
            <div>
              <dt>
                <kbd>S</kbd> / <kbd>Alt</kbd> + drag
              </dt>
              <dd>
                Toggle timeline magnet / temporarily bypass timeline snapping.
              </dd>
            </div>
          )}
          {kind !== "audio" && (
            <div>
              <dt>
                <kbd>Arrow keys</kbd> / <kbd>Shift</kbd> + arrow keys
              </dt>
              <dd>
                When media/handle is focused: move 1 / 10 px, resize (Shift:
                ratio + center anchor), rotate 1 / 10°.
              </dd>
            </div>
          )}
          <div>
            <dt>
              <kbd>Delete</kbd> / <kbd>Backspace</kbd>
            </dt>
            <dd>
              Delete the selected clip, including its linked pair. Undo is
              available.
            </dd>
          </div>
          {kind !== "image" && (
            <>
              <div>
                <dt>
                  <kbd>Space</kbd> / <kbd>K</kbd>
                </dt>
                <dd>
                  Play/pause / pause. Space on a focused button still activates
                  that button.
                </dd>
              </div>
              <div>
                <dt>
                  <kbd>J</kbd> / <kbd>L</kbd>
                </dt>
                <dd>Move backward/forward 1 second, Shift for 5 seconds.</dd>
              </div>
              <div>
                <dt>
                  <kbd>Ctrl/Cmd B</kbd> / <kbd>M</kbd>
                </dt>
                <dd>Split at playhead / mute the selected audio clip.</dd>
              </div>
              <div>
                <dt>
                  <kbd>C</kbd> / <kbd>V</kbd>
                </dt>
                <dd>
                  Razor tool / Selection tool. Click a video or audio clip with
                  Razor to split it.
                </dd>
              </div>
              <div>
                <dt>
                  <kbd>Left/right arrows</kbd>
                </dt>
                <dd>
                  Focused timeline clip: move 0.1 seconds, Shift for 1 second.
                  Focused trim handle: 0.1 seconds.
                </dd>
              </div>
            </>
          )}
          <div>
            <dt>
              <kbd>Escape</kbd>
            </dt>
            <dd>
              Cancel a canvas drag or close a dialog. Does not override text
              input.
            </dd>
          </div>
        </dl>
      </details>
    </section>
  );
}
