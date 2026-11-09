import { clamp, type PCM } from "./project";

// Exact range maxima over cached 128-sample blocks. Query edges still read
// individual samples, so a cut cannot pull a peak from the adjacent clip.
const cache = new WeakMap<PCM, Float32Array>();
const blockSize = 128;

export function waveformPeaks(
  pcm: PCM,
  first: number,
  last: number,
  bins: number,
) {
  const length = pcm.channels[0]?.length ?? 0;
  first = clamp(Math.floor(first), 0, length);
  last = clamp(Math.ceil(last), first, length);
  let blocks = cache.get(pcm);
  if (!blocks) {
    blocks = new Float32Array(Math.ceil(length / blockSize));
    for (const channel of pcm.channels)
      for (let i = 0; i < channel.length; i++) {
        const index = Math.floor(i / blockSize);
        blocks[index] = Math.max(blocks[index], Math.abs(channel[i]));
      }
    cache.set(pcm, blocks);
  }
  const peaks = new Float32Array(Math.max(1, Math.ceil(bins)));
  for (let i = 0; i < peaks.length; i++) {
    let start = first + Math.floor((i * (last - first)) / peaks.length);
    const end = Math.min(
      last,
      Math.max(
        start + 1,
        first + Math.floor(((i + 1) * (last - first)) / peaks.length),
      ),
    );
    let peak = 0;
    while (start < end) {
      if (start % blockSize === 0 && start + blockSize <= end) {
        peak = Math.max(peak, blocks[start / blockSize]);
        start += blockSize;
      } else {
        for (const channel of pcm.channels)
          peak = Math.max(peak, Math.abs(channel[start] ?? 0));
        start++;
      }
    }
    peaks[i] = peak;
  }
  return peaks;
}
