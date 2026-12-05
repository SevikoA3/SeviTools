import { describe, expect, it } from "vitest";
import { encodeGif } from "../src/media/gif-encoder";

describe("GIF encoder", () => {
  it("writes a multi-frame GIF89a stream", () => {
    const frame = new Uint8ClampedArray([255, 0, 0, 255]);
    const encoded = encodeGif(1, 1, [
      { pixels: frame, delayCentiseconds: 10 },
      {
        pixels: new Uint8ClampedArray([0, 0, 255, 255]),
        delayCentiseconds: 10,
      },
    ]);

    expect(new TextDecoder().decode(encoded.slice(0, 6))).toBe("GIF89a");
    expect(encoded.at(-1)).toBe(0x3b);
    expect(encoded.filter((byte) => byte === 0x2c)).toHaveLength(2);
    expect(encoded.filter((byte) => byte === 0x21)).toHaveLength(3);
  });

  it("rejects invalid frame dimensions and empty animations", () => {
    expect(() => encodeGif(0, 1, [])).toThrow();
    expect(() => encodeGif(1, 1, [])).toThrow();
    expect(() =>
      encodeGif(2, 1, [
        {
          pixels: new Uint8ClampedArray([0, 0, 0, 255]),
          delayCentiseconds: 10,
        },
      ]),
    ).toThrow();
  });
});
