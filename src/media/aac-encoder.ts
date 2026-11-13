import { canEncodeAudio } from "mediabunny";

const AAC_OPTIONS = {
  sampleRate: 48000,
  numberOfChannels: 2,
  bitrate: 128000,
};

export async function ensureAacEncoder() {
  if (await canEncodeAudio("aac", AAC_OPTIONS)) return;
  const { registerAacEncoder } = await import("@mediabunny/aac-encoder");
  registerAacEncoder();
}
