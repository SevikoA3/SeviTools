import { useState } from "react";
import { applyAudioRange, type AudioRangeAction } from "../core/audio-range";
import { duration, type Clip, type Project } from "../core/project";
import type { AudioSelection } from "../ui/AudioWaveform";

export function useEditorAudioSelection({
  project,
  clip,
  commit,
  setTime,
  announce,
}: {
  project: Project;
  clip: Clip | undefined;
  commit: (next: Project) => void;
  setTime: (time: number) => void;
  announce: (message: string, isError?: boolean) => void;
}) {
  const [storedSelection, setStoredSelection] = useState<
    AudioSelection & { key: string }
  >();
  const [action, setAction] = useState<AudioRangeAction>("keep");
  const key =
    String(clip?.id) + ":" + String(clip?.in) + ":" + String(clip?.out);
  const selection: AudioSelection =
    storedSelection?.key === key
      ? storedSelection
      : { start: clip?.in ?? 0, end: clip?.out ?? 0 };

  const changeSelection = (next: AudioSelection) => {
    setStoredSelection({ ...next, key });
  };

  const applySelection = () => {
    if (!clip) return;
    const next = applyAudioRange(
      project,
      clip.id,
      selection.start,
      selection.end,
      action,
    );
    if (next === project) return;
    commit(next);
    setTime(Math.min(clip.start, duration(next)));
    announce(
      action === "keep"
        ? "Selection extracted in this clip. Other clips are unchanged. Undo is available."
        : "Selection deleted and the gap closed inside this clip. Other clips are unchanged. Undo is available.",
    );
  };

  return { key, selection, action, setAction, changeSelection, applySelection };
}
