import { MAX_CLIPS } from "../core/project";

export const LIMITS = {
  fileBytes: 256 * 1024 * 1024,
  pcmBytes: 96 * 1024 * 1024,
  imagePixels: 16_777_216,
  seconds: 180,
  clips: MAX_CLIPS,
  assets: 12,
};
