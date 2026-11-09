import { uid, MAX_CLIPS, type Clip, type Project } from "./project";

export type AudioRangeAction = "keep" | "delete";

/** Extract a source interval, or remove it and close the gap inside one audio clip. */
export function applyAudioRange(
  project: Project,
  clipId: string,
  selectionStart: number,
  selectionEnd: number,
  action: AudioRangeAction,
): Project {
  const clip = project.clips.find((item) => item.id === clipId);
  if (
    project.kind !== "audio" ||
    !clip ||
    clip.kind !== "audio" ||
    clip.link ||
    !Number.isFinite(selectionStart) ||
    !Number.isFinite(selectionEnd) ||
    selectionStart < clip.in ||
    selectionEnd > clip.out ||
    selectionStart >= selectionEnd
  )
    return project;

  if (action === "keep") {
    if (selectionStart === clip.in && selectionEnd === clip.out) return project;
    const nextLength = selectionEnd - selectionStart,
      fadeIn = Math.min(
        nextLength,
        Math.max(0, clip.fadeIn - (selectionStart - clip.in)),
      ),
      fadeOut = Math.min(
        nextLength,
        Math.max(0, clip.fadeOut - (clip.out - selectionEnd)),
      );
    return {
      ...project,
      clips: project.clips.map((item) =>
        item.id === clipId
          ? { ...item, in: selectionStart, out: selectionEnd, fadeIn, fadeOut }
          : item,
      ),
    };
  }

  const hasLeft = selectionStart > clip.in,
    hasRight = selectionEnd < clip.out,
    replacements: Clip[] = [];
  if (hasLeft)
    replacements.push({
      ...clip,
      out: selectionStart,
      fadeIn: Math.min(clip.fadeIn, selectionStart - clip.in),
      fadeOut: 0,
    });
  if (hasRight) {
    if (hasLeft && project.clips.length >= MAX_CLIPS) return project;
    replacements.push({
      ...clip,
      id: hasLeft ? uid() : clip.id,
      start: clip.start + (selectionStart - clip.in),
      in: selectionEnd,
      fadeIn: 0,
      fadeOut: Math.min(clip.fadeOut, clip.out - selectionEnd),
    });
  }
  return {
    ...project,
    clips: project.clips.flatMap((item) =>
      item.id === clipId ? replacements : [item],
    ),
  };
}
