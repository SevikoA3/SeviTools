import { useEffect, useMemo, useRef, useState } from "react";
import { createProject, duration, makeClip } from "../../../core/project";
import { useEditorPreview } from "../../../editor/preview/useEditorPreview";
import {
  disposeAssets,
  loadAsset,
  pcmBytes,
  pcmMap,
  type LoadedAsset,
} from "../../../media/assets";
import { download } from "../../../media/download";
import { availableFormats, startExport } from "../../../media/export";
import { PreviewClock, SequentialPreviewFrames } from "../../../media/preview";

export type SoundtrackSource = { loaded: LoadedAsset; in: number; out: number };

type MediaKind = "video" | "audio";

async function readSource(
  file: File,
  kind: MediaKind,
  retainedBytes: number,
  signal: AbortSignal,
): Promise<SoundtrackSource> {
  const loaded = await loadAsset(file, retainedBytes, signal);
  try {
    if (loaded.asset.kind !== kind)
      throw new Error(
        kind === "video" ? "Choose a video file." : "Choose an audio file.",
      );
    const { width, height } = loaded.asset;
    if (kind === "video" && width * height > 1920 * 1080)
      throw new Error("Choose a video within the 1920 × 1080 export pixel limit.");
    const track =
      kind === "video"
        ? await loaded.input?.getPrimaryVideoTrack()
        : await loaded.input?.getPrimaryAudioTrack();
    if (!track) throw new Error(`The ${kind} track is missing.`);
    const start = Math.max(0, await track.getFirstTimestamp());
    const end = await track.computeDuration();
    signal.throwIfAborted();
    if (!(end > start)) throw new Error(`The ${kind} track is empty.`);
    return { loaded, in: start, out: end };
  } catch (error) {
    loaded.image?.close();
    loaded.input?.dispose();
    throw error;
  }
}

export function useSoundtrackEditor(onDirtyChange: (dirty: boolean) => void) {
  const [video, setVideo] = useState<SoundtrackSource>();
  const [audio, setAudio] = useState<SoundtrackSource>();
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ text: "", error: false });
  const [formats, setFormats] =
    useState<Awaited<ReturnType<typeof availableFormats>>>();
  const [preferredFormat, setPreferredFormat] = useState("mp4");
  const assets = useRef(new Map<string, LoadedAsset>());
  const canvas = useRef<HTMLCanvasElement>(null);
  const clock = useRef(new PreviewClock());
  const sequentialPreview = useRef(new SequentialPreviewFrames());
  const active = useRef<AbortController | undefined>(undefined);

  const project = useMemo(() => {
    const next = createProject("video");
    if (!video) return next;
    const { id, width, height, hasAudio } = video.loaded.asset;
    next.width = width;
    next.height = height;
    const picture = makeClip(id, "video", video.out, width, height);
    picture.in = video.in;
    next.clips.push(picture);
    if (hasAudio && !muted)
      next.clips.push({ ...makeClip(id, "audio", video.out), in: video.in });
    if (audio) {
      const out = Math.min(audio.out, audio.in + (video.out - video.in));
      next.clips.push({
        ...makeClip(audio.loaded.asset.id, "audio", out),
        in: audio.in,
      });
    }
    return next;
  }, [video, audio, muted]);
  const seconds = duration(project);
  const bitrate = video?.loaded.asset.videoBitrate ?? 4_000_000;
  const format =
    formats?.find((option) => option.value === preferredFormat)?.value ??
    formats?.[0]?.value;
  const canExport = Boolean(
    format && (audio || (muted && video?.loaded.asset.hasAudio)),
  );
  const timeRef = useRef(0);
  timeRef.current = Math.min(time, Math.max(0, seconds - 0.00001));
  const dirty = Boolean(video) || busy;

  useEffect(() => {
    onDirtyChange(dirty);
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [dirty, onDirtyChange]);
  useEffect(
    () => () => {
      const job = active.current;
      active.current = undefined;
      job?.abort();
      void clock.current.dispose();
      sequentialPreview.current.reset();
      disposeAssets(assets.current);
    },
    [],
  );
  useEffect(() => {
    if (!seconds) return;
    let current = true;
    setFormats(undefined);
    void availableFormats(project, bitrate).then(
      (options) => {
        if (current) setFormats(options);
      },
      () => {
        if (current) setFormats([]);
      },
    );
    return () => {
      current = false;
    };
  }, [project, seconds, bitrate]);

  function announce(text: string, error = false) {
    setFeedback({ text, error });
  }
  useEditorPreview({
    project,
    playing,
    assetVersion: 0,
    time,
    timeRef,
    setTime,
    canvas,
    clock,
    sequentialPreview,
    assets,
    announce,
  });

  function pause() {
    const position = clock.current.pause();
    if (playing) setTime(position);
    setPlaying(false);
  }
  function seek(position: number) {
    pause();
    clock.current.seek(position);
    setTime(position);
  }
  async function togglePlayback() {
    if (playing) return pause();
    try {
      const started = await clock.current.play(
        project,
        assets.current,
        time >= seconds ? 0 : time,
        () => {
          setPlaying(false);
          setTime(seconds);
        },
      );
      if (started) setPlaying(true);
    } catch {
      announce("Preview could not play. Try again.", true);
    }
  }

  async function run(operation: (signal: AbortSignal) => Promise<void>) {
    if (active.current) return;
    const job = new AbortController();
    active.current = job;
    pause();
    setBusy(true);
    try {
      await operation(job.signal);
    } catch (error) {
      if (!job.signal.aborted)
        announce(
          error instanceof Error ? error.message : "Could not process the file.",
          true,
        );
    } finally {
      if (active.current === job) {
        active.current = undefined;
        setBusy(false);
        if (job.signal.aborted) announce("Processing cancelled.");
      }
    }
  }

  function removeSource(source: SoundtrackSource | undefined) {
    if (!source) return;
    source.loaded.input?.dispose();
    assets.current.delete(source.loaded.asset.id);
  }
  function choose(file: File | undefined, kind: MediaKind) {
    if (!file) return;
    void run(async (signal) => {
      announce(`Reading ${file.name}…`);
      const other = kind === "video" ? audio : video;
      const retained = new Map(
        other ? [[other.loaded.asset.id, other.loaded]] : [],
      );
      const source = await readSource(file, kind, pcmBytes(retained), signal).catch(
        (error: unknown) => {
          const reason =
            error instanceof Error ? error.message : "Could not read the file.";
          throw new Error(`${file.name}: ${reason}`, { cause: error });
        },
      );
      if (signal.aborted) {
        source.loaded.input?.dispose();
        return;
      }
      if (kind === "video") {
        sequentialPreview.current.reset();
        removeSource(video);
        seek(0);
        setVideo(source);
      } else {
        removeSource(audio);
        setAudio(source);
      }
      assets.current.set(source.loaded.asset.id, source.loaded);
      announce(`${file.name} is ready.`);
    });
  }

  function exportVideo() {
    if (!video || !canExport || (format !== "mp4" && format !== "webm")) return;
    void run(async (signal) => {
      announce("Exporting video locally…");
      let reported = 0;
      const job = startExport(
        {
          project,
          assets: [video.loaded.asset],
          pcm: pcmMap(assets.current),
          format,
          bitrate,
        },
        (progress) => {
          const percent = Math.floor(progress * 10) * 10;
          if (signal.aborted || percent <= reported) return;
          reported = percent;
          announce(`Exporting video locally · ${percent}%`);
        },
      );
      signal.addEventListener("abort", job.cancel, { once: true });
      try {
        const result = await job.promise;
        signal.throwIfAborted();
        const suffix = audio ? "with-audio" : "muted";
        const name = `${video.loaded.asset.name.replace(/\.[^.]+$/, "")}-${suffix}.${format}`;
        if (result.blob) download(result.blob, name);
        else if (result.temp) {
          const link = document.createElement("a");
          link.href = `./__sevitools_export/${result.temp}?name=${encodeURIComponent(name)}`;
          link.download = name;
          link.click();
        }
        announce("Video export complete.");
      } finally {
        signal.removeEventListener("abort", job.cancel);
      }
    });
  }

  function removeAudio() {
    pause();
    removeSource(audio);
    setAudio(undefined);
    announce("Added audio removed.");
  }

  function toggleMute() {
    pause();
    setMuted((value) => !value);
  }

  return {
    video,
    audio,
    muted,
    time: Math.min(time, seconds),
    seconds,
    playing,
    busy,
    feedback,
    formats,
    format,
    canExport,
    canvas,
    choose,
    removeAudio,
    toggleMute,
    togglePlayback,
    seek,
    exportVideo,
    setPreferredFormat,
    cancel: () => active.current?.abort(),
  };
}
