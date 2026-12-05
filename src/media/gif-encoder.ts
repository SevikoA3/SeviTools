export type GifFrame = {
  pixels: Uint8ClampedArray;
  delayCentiseconds: number;
};

class GifWriter {
  private bytes = new Uint8Array(1024);
  private length = 0;

  byte(value: number) {
    if (this.length === this.bytes.length) {
      const expanded = new Uint8Array(this.bytes.length * 2);
      expanded.set(this.bytes);
      this.bytes = expanded;
    }
    this.bytes[this.length++] = value;
  }

  word(value: number) {
    this.byte(value & 255);
    this.byte((value >>> 8) & 255);
  }

  bytesFrom(values: Uint8Array) {
    for (const value of values) this.byte(value);
  }

  finish() {
    return this.bytes.slice(0, this.length);
  }
}

function colorTable() {
  const palette = new Uint8Array(256 * 3);
  for (let index = 0; index < 256; index++) {
    palette[index * 3] = Math.round((((index >> 5) & 7) * 255) / 7);
    palette[index * 3 + 1] = Math.round((((index >> 2) & 7) * 255) / 7);
    palette[index * 3 + 2] = Math.round(((index & 3) * 255) / 3);
  }
  return palette;
}

function indexedPixels(pixels: Uint8ClampedArray) {
  const indexed = new Uint8Array(pixels.length / 4);
  for (let source = 0, target = 0; source < pixels.length; source += 4) {
    indexed[target++] =
      ((pixels[source] >> 5) << 5) |
      ((pixels[source + 1] >> 5) << 2) |
      (pixels[source + 2] >> 6);
  }
  return indexed;
}

function lzwData(pixels: Uint8Array) {
  const minimumCodeSize = 8;
  const clearCode = 1 << minimumCodeSize;
  const endCode = clearCode + 1;
  const data: number[] = [];
  let currentByte = 0;
  let bitCount = 0;
  let codeSize = minimumCodeSize + 1;
  let nextCode = endCode + 1;
  let block = new Uint8Array(255);
  let blockLength = 0;
  const dictionary = new Map<number, number>();

  const flushBlock = () => {
    if (!blockLength) return;
    data.push(blockLength, ...block.subarray(0, blockLength));
    blockLength = 0;
  };
  const writeByte = (value: number) => {
    block[blockLength++] = value;
    if (blockLength === block.length) flushBlock();
  };
  const writeCode = (code: number) => {
    currentByte |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      writeByte(currentByte & 255);
      currentByte >>>= 8;
      bitCount -= 8;
    }
  };

  writeCode(clearCode);
  let prefix = pixels[0];
  for (let index = 1; index < pixels.length; index++) {
    const symbol = pixels[index];
    const key = (prefix << 8) | symbol;
    const existing = dictionary.get(key);
    if (existing !== undefined) {
      prefix = existing;
      continue;
    }

    writeCode(prefix);
    if (nextCode < 4096) {
      dictionary.set(key, nextCode++);
      if (nextCode === 1 << codeSize && codeSize < 12) codeSize++;
    } else {
      writeCode(clearCode);
      dictionary.clear();
      codeSize = minimumCodeSize + 1;
      nextCode = endCode + 1;
    }
    prefix = symbol;
  }

  writeCode(prefix);
  writeCode(endCode);
  if (bitCount) writeByte(currentByte & 255);
  flushBlock();
  data.push(0);
  return Uint8Array.from(data);
}

export function encodeGif(
  width: number,
  height: number,
  frames: readonly GifFrame[],
): Uint8Array {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 65535 ||
    height > 65535 ||
    frames.length === 0 ||
    frames.some(
      ({ pixels, delayCentiseconds }) =>
        pixels.length !== width * height * 4 ||
        !Number.isInteger(delayCentiseconds) ||
        delayCentiseconds < 1 ||
        delayCentiseconds > 65535,
    )
  )
    throw new Error("GIF dimensions, frame data, or timing are invalid.");

  const writer = new GifWriter();
  writer.bytesFrom(new TextEncoder().encode("GIF89a"));
  writer.word(width);
  writer.word(height);
  writer.byte(0xf7);
  writer.byte(0);
  writer.byte(0);
  writer.bytesFrom(colorTable());
  writer.bytesFrom(
    new Uint8Array([
      0x21, 0xff, 0x0b, 0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32,
      0x2e, 0x30, 0x03, 0x01, 0x00, 0x00, 0x00,
    ]),
  );

  for (const frame of frames) {
    writer.bytesFrom(new Uint8Array([0x21, 0xf9, 0x04, 0x00]));
    writer.word(frame.delayCentiseconds);
    writer.bytesFrom(new Uint8Array([0x00, 0x00, 0x2c]));
    writer.word(0);
    writer.word(0);
    writer.word(width);
    writer.word(height);
    writer.byte(0);
    writer.byte(8);
    writer.bytesFrom(lzwData(indexedPixels(frame.pixels)));
  }

  writer.byte(0x3b);
  return writer.finish();
}
