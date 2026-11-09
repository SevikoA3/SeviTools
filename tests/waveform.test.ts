import { describe, expect, it } from "vitest";
import { waveformPeaks } from "../src/core/waveform";

describe("sample-accurate waveform envelopes", () => {
  it("uses only the requested source interval, with exact bins and both channels", () => {
    const pcm = {
      rate: 4,
      channels: [
        new Float32Array([
          0, 0, 0, 0, 0.25, -0.25, 0.25, -0.25, 0, 0, 0, 0, 0.75, -0.75, 0.75,
          -0.75,
        ]),
        new Float32Array(16),
      ],
    };
    expect([...waveformPeaks(pcm, 0, 8, 4)]).toEqual([0, 0, 0.25, 0.25]);
    expect([...waveformPeaks(pcm, 8, 16, 4)]).toEqual([0, 0, 0.75, 0.75]);
    const stereo = {
      rate: 4,
      channels: [new Float32Array(4), new Float32Array([0, -1, 0, 0.5])],
    };
    expect([...waveformPeaks(stereo, 0, 4, 4)]).toEqual([0, 1, 0, 0.5]);
  });
  it("never skips isolated transients or reads past a trim boundary", () => {
    const data = new Float32Array(20000);
    data[143] = -1;
    data[17599] = 0.5;
    const pcm = { rate: 48000, channels: [data] };
    expect([...waveformPeaks(pcm, 0, 20000, 2)]).toEqual([1, 0.5]);
    expect([...waveformPeaks(pcm, 144, 17599, 2)]).toEqual([0, 0]);
    expect([...waveformPeaks(pcm, 143, 144, 4)]).toEqual([1, 1, 1, 1]);
  });
});
