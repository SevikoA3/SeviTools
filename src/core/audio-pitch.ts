import { clamp, type Clip } from "./project";

export function pitchOf(clip: Clip) {
  const valid = (n: number | undefined, bound: number) =>
    Number.isFinite(n) ? clamp(n!, -bound, bound) : 0;
  return valid(clip.pitchSemitones, 24) + valid(clip.pitchCents, 100) / 100;
}
