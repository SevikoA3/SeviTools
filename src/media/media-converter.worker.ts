/// <reference lib="webworker" />
import {
  ALL_FORMATS,
  AdtsOutputFormat,
  BlobSource,
  BufferTarget,
  Conversion,
  FlacOutputFormat,
  Input,
  MkvOutputFormat,
  Mp3OutputFormat,
  Mp4OutputFormat,
  MovOutputFormat,
  MpegTsOutputFormat,
  OggOutputFormat,
  Output,
  WavOutputFormat,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
  type OutputFormat,
} from "mediabunny";
import { LIMITS } from "./limits";
import type {
  ConversionFormat,
  MediaProbe,
  TrimRange,
} from "./media-converter";
import { assertConversionTracks } from "./media-converter";
import { ensureAacEncoder } from "./aac-encoder";

const maxOutputBytes = 48 * 1024 * 1024;
type Request = {
  mode?: "probe" | "convert";
  file?: File;
  format?: ConversionFormat;
  trim?: TrimRange;
};
type Preset = ConversionFormat & {
  videoCodec?: "avc" | "hevc" | "av1" | "vp9" | "vp8";
  audioCodec?: "aac" | "opus" | "vorbis" | "mp3" | "flac" | "pcm-s16";
};
function videoContainer(id: string): OutputFormat {
  if (id === "mp4") return new Mp4OutputFormat({ fastStart: "fragmented" });
  if (id === "mov") return new MovOutputFormat({ fastStart: "fragmented" });
  if (id === "mkv") return new MkvOutputFormat();
  if (id === "ts") return new MpegTsOutputFormat();
  return new WebMOutputFormat();
}
function audioContainer(id: string): OutputFormat {
  if (id === "wav") return new WavOutputFormat();
  if (id === "ogg") return new OggOutputFormat();
  if (id === "m4a") return new Mp4OutputFormat({ fastStart: "fragmented" });
  if (id === "aac") return new AdtsOutputFormat();
  if (id === "mp3") return new Mp3OutputFormat();
  return new FlacOutputFormat();
}
function videoPresets(hasAudio: boolean): Preset[] {
  const formats: {
    id: string;
    label: string;
    extension: string;
    mime: string;
    codecs: Preset["videoCodec"][];
    audio: Preset["audioCodec"][];
  }[] = [
    {
      id: "mp4",
      label: "MP4",
      extension: "mp4",
      mime: "video/mp4",
      codecs: ["avc", "hevc", "av1", "vp9"],
      audio: ["aac", "opus"],
    },
    {
      id: "mov",
      label: "MOV",
      extension: "mov",
      mime: "video/quicktime",
      codecs: ["avc", "hevc"],
      audio: ["aac", "pcm-s16"],
    },
    {
      id: "mkv",
      label: "MKV",
      extension: "mkv",
      mime: "video/x-matroska",
      codecs: ["avc", "hevc", "av1", "vp9", "vp8"],
      audio: ["aac", "opus", "vorbis"],
    },
    {
      id: "webm",
      label: "WebM",
      extension: "webm",
      mime: "video/webm",
      codecs: ["av1", "vp9", "vp8"],
      audio: ["opus", "vorbis"],
    },
    {
      id: "ts",
      label: "MPEG-TS",
      extension: "ts",
      mime: "video/mp2t",
      codecs: ["avc", "hevc"],
      audio: ["aac", "mp3"],
    },
  ];
  return formats.flatMap((container) =>
    container.codecs.flatMap((videoCodec) =>
      (hasAudio ? container.audio : [undefined]).map((audioCodec) => ({
        id: `${container.id}-${videoCodec}${audioCodec ? `-${audioCodec}` : ""}`,
        label: `${container.label} · ${videoCodec!.toUpperCase()}${audioCodec ? ` / ${audioCodec.toUpperCase()}` : ""}`,
        extension: container.extension,
        mime: container.mime,
        track: "video" as const,
        videoCodec,
        audioCodec,
      })),
    ),
  );
}
function audioPresets(): Preset[] {
  return [
    {
      id: "wav-pcm-s16",
      label: "WAV · PCM 16-bit",
      extension: "wav",
      mime: "audio/wav",
      track: "audio",
      audioCodec: "pcm-s16",
    },
    {
      id: "ogg-opus",
      label: "Ogg · Opus",
      extension: "ogg",
      mime: "audio/ogg",
      track: "audio",
      audioCodec: "opus",
    },
    {
      id: "m4a-aac",
      label: "M4A · AAC",
      extension: "m4a",
      mime: "audio/mp4",
      track: "audio",
      audioCodec: "aac",
    },
    {
      id: "aac-aac",
      label: "AAC · ADTS",
      extension: "aac",
      mime: "audio/aac",
      track: "audio",
      audioCodec: "aac",
    },
    {
      id: "mp3-mp3",
      label: "MP3",
      extension: "mp3",
      mime: "audio/mpeg",
      track: "audio",
      audioCodec: "mp3",
    },
    {
      id: "flac-flac",
      label: "FLAC",
      extension: "flac",
      mime: "audio/flac",
      track: "audio",
      audioCodec: "flac",
    },
  ];
}
function bitrateFor(codec: Preset["videoCodec"]) {
  return codec === "avc" ? 4_000_000 : 3_000_000;
}
async function probe(file: File): Promise<MediaProbe> {
  if (file.size > LIMITS.fileBytes)
    throw new Error(
      "MP4 files are limited to 256 MiB on this device. Choose a smaller file.",
    );
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  try {
    const duration = await input.computeDuration();
    if (
      !Number.isFinite(duration) ||
      duration <= 0 ||
      duration > LIMITS.seconds
    )
      throw new Error("Video duration must be between 0 and 180 seconds.");
    const video = await input.getPrimaryVideoTrack();
    if (!video)
      throw new Error(
        "This MP4 has no readable video track. Choose a video file.",
      );
    if (!(await video.canDecode()))
      throw new Error(
        "A video decoder for this MP4 is unavailable in this browser.",
      );
    const width = await video.getDisplayWidth();
    const height = await video.getDisplayHeight();
    if (width * height > 1920 * 1080)
      throw new Error(
        "Video conversion is limited to 1920 × 1080. Trim or resize a smaller source first.",
      );
    const audio = await input.getPrimaryAudioTrack();
    if (audio && !(await audio.canDecode()))
      throw new Error(
        "The MP4 audio decoder is unavailable. The source was not changed.",
      );
    const audioInfo = audio
      ? { sampleRate: 48_000, numberOfChannels: 2 }
      : undefined;
    if (audio) await ensureAacEncoder().catch(() => {});
    const videoOptions = { width, height, bitrate: 4_000_000, frameRate: 30 };
    const supportedVideo: Preset[] = [];
    for (const preset of videoPresets(!!audio)) {
      const container = videoContainer(preset.id.split("-")[0]);
      if (!container.getSupportedCodecs().includes(preset.videoCodec!))
        continue;
      if (
        audio &&
        (!preset.audioCodec ||
          !container.getSupportedCodecs().includes(preset.audioCodec))
      )
        continue;
      if (
        !(await canEncodeVideo(preset.videoCodec!, {
          ...videoOptions,
          bitrate: bitrateFor(preset.videoCodec),
        }))
      )
        continue;
      if (
        audio &&
        !(await canEncodeAudio(preset.audioCodec!, {
          ...audioInfo!,
          bitrate: preset.audioCodec === "pcm-s16" ? undefined : 128_000,
        }))
      )
        continue;
      supportedVideo.push(preset);
    }
    const supportedAudio: Preset[] = [];
    if (audio) {
      for (const preset of audioPresets()) {
        const container = audioContainer(preset.id.split("-")[0]);
        if (!container.getSupportedCodecs().includes(preset.audioCodec!))
          continue;
        if (
          preset.audioCodec !== "pcm-s16" &&
          !(await canEncodeAudio(preset.audioCodec!, {
            ...audioInfo!,
            bitrate: 128_000,
          }))
        )
          continue;
        supportedAudio.push(preset);
      }
    }
    if (!supportedVideo.length && !supportedAudio.length)
      throw new Error(
        "This browser has no compatible video or audio encoder for this file. Try a browser with WebCodecs support.",
      );
    return {
      duration,
      width,
      height,
      hasAudio: !!audio,
      videoFormats: supportedVideo.map(
        ({ id, label, extension, mime, track }) => ({
          id,
          label,
          extension,
          mime,
          track,
        }),
      ),
      audioFormats: supportedAudio.map(
        ({ id, label, extension, mime, track }) => ({
          id,
          label,
          extension,
          mime,
          track,
        }),
      ),
    };
  } finally {
    input.dispose();
  }
}
async function convert(
  file: File,
  selected: ConversionFormat,
  trim?: TrimRange,
) {
  // Repeat the source/codec checks in this independent worker. A caller cannot
  // bypass limits or use stale options from a previous source.
  const details = await probe(file);
  if (
    trim &&
    (!Number.isFinite(trim.start) ||
      !Number.isFinite(trim.end) ||
      trim.start < 0 ||
      trim.end <= trim.start ||
      trim.end > details.duration)
  )
    throw new Error("Choose a start time before the end, within the video.");
  if (
    ![...details.videoFormats, ...details.audioFormats].some(
      (item) => item.id === selected.id && item.track === selected.track,
    )
  )
    throw new Error("Choose a supported output format for this source.");
  const preset = [
    ...videoPresets(true),
    ...videoPresets(false),
    ...audioPresets(),
  ].find((item) => item.id === selected.id);
  if (!preset || preset.track !== selected.track)
    throw new Error("Choose a supported output format.");
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  const target = new BufferTarget();
  target.on("write", ({ end }) => {
    if (end > maxOutputBytes)
      throw new Error(
        "Converted output exceeds the 48 MiB encoded-output limit. Choose a shorter video or a smaller source.",
      );
  });
  const format =
    selected.track === "video"
      ? videoContainer(selected.id.split("-")[0])
      : audioContainer(selected.id.split("-")[0]);
  const output = new Output({ format, target });
  try {
    const conversion = await Conversion.init({
      input,
      output,
      tracks: "primary",
      showWarnings: false,
      copy: false,
      trim,
      ...(selected.track === "video"
        ? {
            video: {
              codec: preset.videoCodec!,
              bitrate: bitrateFor(preset.videoCodec!),
              frameRate: 30,
            },
            ...(preset.audioCodec
              ? {
                  audio: {
                    codec: preset.audioCodec,
                    sampleRate: 48_000,
                    numberOfChannels: 2,
                    ...(preset.audioCodec === "pcm-s16"
                      ? { sampleFormat: "s16" as const }
                      : { bitrate: 128_000 }),
                  },
                }
              : { audio: { discard: true } }),
          }
        : {
            video: { discard: true },
            audio: {
              codec: preset.audioCodec!,
              sampleRate: 48_000,
              numberOfChannels: 2,
              ...(preset.audioCodec === "pcm-s16"
                ? { sampleFormat: "s16" as const }
                : { bitrate: 128_000 }),
            },
          }),
    });
    assertConversionTracks(conversion, selected.track, details.hasAudio);
    conversion.onProgress = (progress) => self.postMessage({ progress });
    await conversion.execute();
    const blob = new Blob([target.buffer!], { type: selected.mime });
    self.postMessage({ result: { blob, size: blob.size } });
  } finally {
    if (output.state !== "finalized") await output.cancel();
    input.dispose();
  }
}
self.onmessage = async (event: MessageEvent<Request>) => {
  const { file, format, mode, trim } = event.data;
  if (!file || !mode) return;
  try {
    if (mode === "probe") self.postMessage({ probe: await probe(file) });
    else {
      if (!format) throw new Error("Select an output format.");
      await convert(file, format, trim);
    }
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : "Conversion failed.",
    });
  } finally {
    self.close();
  }
};
