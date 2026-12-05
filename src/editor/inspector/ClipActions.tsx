import { RotateCcw, Scissors, Trash2, Unlink } from "lucide-react";
import type { Clip, Project } from "../../core/project";
import { LIMITS } from "../../media/limits";
import { Button } from "../../ui/primitives";

export function ClipActions({
  clip,
  project,
  time,
  busy,
  split,
  unlink,
  onDelete,
  reverseVideo,
}: {
  clip: Clip;
  project: Project;
  time: number;
  busy: boolean;
  split: (id: string, time: number) => void;
  unlink: () => void;
  onDelete: () => void;
  reverseVideo: () => Promise<void>;
}) {
  const splitExceedsLimit =
    project.clips.length +
      project.clips.filter(
        (item) => item.id === clip.id || (clip.link && item.link === clip.link),
      ).length >
    LIMITS.clips;
  return (
    <div
      className="clip-actions"
      role="group"
      aria-label="Selected clip actions"
    >
      <Button
        disabled={
          busy ||
          splitExceedsLimit ||
          time <= clip.start ||
          time >= clip.start + clip.out - clip.in
        }
        onClick={() => split(clip.id, time)}
        title="Split at the playhead (Ctrl/Cmd B)"
      >
        <Scissors size={16} />
        Split at playhead
      </Button>
      {clip.link && (
        <Button disabled={busy} onClick={unlink}>
          <Unlink size={16} />
          Unlink audio
        </Button>
      )}
      {clip.kind === "video" && (
        <>
          <Button disabled={busy} onClick={() => void reverseVideo()}>
            <RotateCcw size={16} />
            Reverse video
          </Button>
          <small>
            Reverse the trimmed range and any linked audio. Unlinked audio stays
            unchanged. Creates a local WebM copy at 30 fps, up to 1080p / 180
            seconds / 48 MiB. Re-encoding may change quality. Uses one asset
            slot; Undo keeps the original.
          </small>
        </>
      )}
      <Button variant="danger" disabled={busy} onClick={onDelete}>
        <Trash2 size={16} />
        Delete clip
      </Button>
      {clip.link && (
        <small>
          Linked tracks move, trim, split, and delete together. Unlink to edit
          independently.
        </small>
      )}
      {splitExceedsLimit && (
        <small>
          Splitting requires an additional clip slot. The project limit is 24
          clips; linked pairs need two slots.
        </small>
      )}
    </div>
  );
}
