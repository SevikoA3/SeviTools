// Appended inside the verified runtime's message handler, not a standalone module.
await initialized;
if (
  !Number.isFinite(data.rate) ||
  data.rate < 8000 ||
  data.rate > 192000 ||
  !data.samples.length ||
  data.samples.length / data.rate > 180
)
  throw Error("Speech audio must be 0–180 seconds at 8–192 kHz.");
for (const sample of data.samples) {
  if (!Number.isFinite(sample)) throw Error("Speech PCM data is invalid.");
}

const denoiser = createOfflineSpeechDenoiser(Module);
let enhancedAudio;
try {
  enhancedAudio = denoiser.run(data.samples, data.rate);
} finally {
  denoiser.free();
}

if (enhancedAudio.sampleRate !== 16000)
  throw Error("GTCRN returned an unexpected sample rate.");

const frames = Math.round((data.samples.length / data.rate) * 16000);
if (Math.abs(enhancedAudio.samples.length - frames) > 512)
  throw Error("GTCRN output duration is outside the allowed tolerance.");

if (
  !Number.isFinite(data.in) ||
  !Number.isFinite(data.out) ||
  data.in < 0 ||
  data.out <= data.in ||
  data.out > data.samples.length / data.rate + 1 / 16000
)
  throw Error("GTCRN trim range is invalid.");

function createWav(startFrame, endFrame) {
  const frameCount = endFrame - startFrame;
  const bytes = new ArrayBuffer(44 + frameCount * 2);
  const view = new DataView(bytes);
  const writeText = (offset, text) => {
    for (let index = 0; index < text.length; index++) {
      view.setUint8(offset + index, text.charCodeAt(index));
    }
  };

  writeText(0, "RIFF");
  view.setUint32(4, bytes.byteLength - 8, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, frameCount * 2, true);

  for (let index = 0; index < frameCount; index++) {
    const sample = enhancedAudio.samples[startFrame + index] ?? 0;
    if (!Number.isFinite(sample))
      throw Error("GTCRN returned invalid PCM data.");
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + index * 2, Math.round(clamped * 32767), true);
  }

  return new Blob([bytes], { type: "audio/wav" });
}

const startFrame = Math.min(frames, Math.round(data.in * 16000));
const endFrame = Math.min(frames, Math.round(data.out * 16000));
postMessage({
  sourceWav: createWav(0, frames),
  wav: createWav(startFrame, endFrame),
  seconds: (endFrame - startFrame) / 16000,
  totalMs: performance.now() - begin,
});
} catch (error) {
  postMessage({
    error: error instanceof Error ? error.message : String(error),
  });
}};
