import { useEffect, useRef, useState } from "react";
import {
  probeMedia,
  startMediaConversion,
  type ConversionFormat,
  type MediaProbe,
  type TrimRange,
} from "../../../media/media-converter";
import { useFileDrop } from "../../../ui/useFileDrop";

type Result = { blob: Blob; name: string; format: ConversionFormat };
const fileLimit = 256 * 1048576;
export function useMp4Conversion(
  track: "video" | "audio",
  onDirtyChange: (dirty: boolean) => void,
) {
  const [file, setFile] = useState<File>();
  const [probe, setProbe] = useState<MediaProbe>();
  const [formatId, setFormatId] = useState("");
  const [result, setResult] = useState<Result>();
  const [busy, setBusy] = useState(false);
  const [probing, setProbing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState(
    "Choose an MP4 video. Available formats depend on this browser's local codecs.",
  );
  const [error, setError] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const job = useRef<ReturnType<typeof startMediaConversion> | undefined>(
    undefined,
  );
  const probeJob = useRef<ReturnType<typeof probeMedia> | undefined>(undefined);
  const sourceVersion = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      job.current?.cancel();
      probeJob.current?.cancel();
    };
  }, []);
  useEffect(() => {
    onDirtyChange(busy || !!file || !!result);
    if (!busy && !file && !result) return;
    const unload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [busy, file, result, onDirtyChange]);
  const setSource = async (next: File | undefined) => {
    if (!next || job.current) return;
    const request = ++sourceVersion.current;
    probeJob.current?.cancel();
    probeJob.current = undefined;
    setProbing(false);
    setFile(undefined);
    setProbe(undefined);
    setResult(undefined);
    setFormatId("");
    setError(false);
    if (next.size > fileLimit) {
      setError(true);
      setStatus(
        "MP4 files are limited to 256 MiB. Choose a smaller local file.",
      );
      return;
    }
    setFile(next);
    setStatus("Checking local video and audio decoders…");
    setProbing(true);
    let current: ReturnType<typeof probeMedia> | undefined;
    try {
      current = probeMedia(next);
      probeJob.current = current;
      const details = await current.promise;
      if (!mounted.current || request !== sourceVersion.current) return;
      setProbe(details);
      const formats =
        track === "video" ? details.videoFormats : details.audioFormats;
      setFormatId(formats[0]?.id ?? "");
      setStatus(
        track === "audio" && !details.hasAudio
          ? "This video has no audio track."
          : formats.length
            ? "Choose an output format."
            : "No compatible output format is available.",
      );
    } catch (reason) {
      if (!mounted.current || request !== sourceVersion.current) return;
      setFile(undefined);
      setError(true);
      setStatus(
        reason instanceof Error
          ? reason.message
          : "Could not read this MP4. Choose another file.",
      );
    } finally {
      if (probeJob.current === current) probeJob.current = undefined;
      if (mounted.current && request === sourceVersion.current) {
        setProbing(false);
        if (input.current) input.current.value = "";
      }
    }
  };
  const drop = useFileDrop(
    (files) =>
      void setSource(
        files.find((item) => item.type.startsWith("video/")) ?? files[0],
      ),
    busy,
  );
  const options =
    (track === "video" ? probe?.videoFormats : probe?.audioFormats) ?? [];
  const run = async (trim?: TrimRange) => {
    if (!file || job.current) return;
    const format = options.find((item) => item.id === formatId);
    if (!format) return;
    setBusy(true);
    setProgress(0);
    setError(false);
    setStatus(
      track === "video"
        ? `Converting video to ${format.label} locally…`
        : `Extracting audio as ${format.label} locally…`,
    );
    try {
      const current = startMediaConversion(
        file,
        format,
        (value) => {
          if (mounted.current) setProgress(value);
        },
        trim,
      );
      job.current = current;
      const result = await current.promise;
      if (!mounted.current) return;
      const name = `${file.name.replace(/\.[^.]*$/, "") || "video"}.${format.extension}`;
      const item = { ...result, name, format };
      setResult(item);
      setStatus(
        `${format.label} ready · ${(result.size / 1048576).toFixed(2)} MiB · stays in browser memory until download or trim.`,
      );
    } catch (reason) {
      if (!mounted.current) return;
      setError(true);
      setStatus(
        reason instanceof Error
          ? reason.message
          : "Conversion failed. Try another available format.",
      );
    } finally {
      job.current = undefined;
      if (mounted.current) setBusy(false);
    }
  };
  function selectFormat(id: string) {
    setFormatId(id);
    setResult(undefined);
  }

  return {
    file,
    probe,
    formatId,
    options,
    result,
    busy,
    probing,
    progress,
    status,
    error,
    input,
    drop,
    setSource,
    run,
    selectFormat,
    clearResult: () => setResult(undefined),
    cancel: () => job.current?.cancel(),
  };
}
