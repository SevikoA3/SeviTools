/// <reference lib="webworker" />
import { duration, type Project, type PCM } from "../core/project";
import { createAudioMixer } from "./audio-mixer";

self.onmessage = async (
  event: MessageEvent<{ project: Project; pcm: Record<string, PCM> }>,
) => {
  try {
    const { project, pcm } = event.data;
    const seconds = duration(project);
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 180)
      throw new Error("Audio preview duration must be 0–180 seconds.");
    const frames = Math.round(seconds * 48000);
    const channels = [new Float32Array(frames), new Float32Array(frames)];
    const mixer = await createAudioMixer(project, pcm);
    for (let at = 0; at < frames; at += 4800) {
      const n = Math.min(4800, frames - at);
      const data = mixer.mix(at / 48000, n);
      for (let ch = 0; ch < 2; ch++)
        for (let i = 0; i < n; i++) channels[ch][at + i] = data[i * 2 + ch];
      if (at % 48000 === 0) self.postMessage({ progress: (at + n) / frames });
    }
    self.postMessage(
      { channels },
      channels.map((plane) => plane.buffer),
    );
  } catch (error) {
    self.postMessage({
      error:
        error instanceof Error ? error.message : "Local pitch preview failed.",
    });
  }
};
