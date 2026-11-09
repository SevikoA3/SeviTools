interface StretchModule {
  HEAP8: Int8Array;
  _configure(
    channels: number,
    block: number,
    interval: number,
    split: boolean,
  ): void;
  _setTransposeSemitones(semitones: number, tonalityLimit: number): void;
  _inputLatency(): number;
  _outputLatency(): number;
  _intervalSamples(): number;
  _setBuffers(channels: number, length: number): number;
  _reset(): void;
  _process(inputFrames: number, outputFrames: number): void;
}
export default function initialize(): Promise<StretchModule>;
