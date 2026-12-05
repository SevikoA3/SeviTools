import { LocalMediaTools } from "./LocalMediaTools";
import { EditorHeader } from "./EditorHeader";
import { EditorInspector } from "./inspector/EditorInspector";
import { ClipActions } from "./inspector/ClipActions";
import { AudioRangeControls } from "./inspector/AudioRangeControls";
import { VisualClipControls } from "./inspector/VisualClipControls";
import { ClipTimingControls } from "./inspector/ClipTimingControls";
import { useEditorImport } from "./useEditorImport";
import { PreviewCanvas } from "./preview/PreviewCanvas";
import { PreviewZoom } from "./preview/PreviewZoom";
import { PreviewTransport } from "./preview/PreviewTransport";
import { canvasBlob } from "../media/encode-canvas";
import { download } from "../media/download";
import { ExportSettings } from "./inspector/ExportSettings";
import { AssetPanel } from "./AssetPanel";
import { useTransformDrag } from "./preview/useTransformDrag";
import { useEditorPreview } from "./preview/useEditorPreview";
import { useProjectHistory } from "./history/useProjectHistory";
import { EditorShortcuts } from "./EditorShortcuts";
import { ImageComparison } from "./preview/ImageComparison";
import { useCallback, useEffect, useRef, useState } from "react";
import { Upload, FolderOpen, Image as ImageIcon, X } from "lucide-react";
import {
  editClip,
  splitClip,
  unlinkClip,
  removeClip,
  duration,
  clamp,
  normalizeTracks,
  addTrack,
  editTrack,
  type Clip,
  type Project,
  type Transform,
  type Kind,
} from "../core/project";
import {
  loadAsset,
  disposeAssets,
  pcmBytes,
  pcmMap,
  LIMITS,
  type LoadedAsset,
} from "../media/assets";
import { paint, PreviewClock, SequentialPreviewFrames } from "../media/preview";
import {
  availableFormats,
  startExport,
  type ExportFormat,
} from "../media/export";
import { saveProject, restoreProject } from "../core/storage";
import { Button, SelectField } from "../ui/primitives";
import { Timeline } from "./timeline/Timeline";
import { coversFrame } from "../core/snapping";
import { sourceFormat, originalExport } from "../core/export-settings";
import { cropToAspect } from "../core/image-crop";
import { applyAudioRange, type AudioRangeAction } from "../core/audio-range";
import AudioWaveform, { type AudioSelection } from "../ui/AudioWaveform";
import { applyReversedAsset } from "../core/video-reverse";
import { startVideoReverse } from "../media/video-reverse";

export default function Editor({
  kind,
  title,
  onBack,
  onDirtyChange,
  initialFile,
  onInitialFileConsumed,
}: {
  kind: Kind;
  title: string;
  onBack: () => void;
  onDirtyChange: (dirty: boolean) => void;
  initialFile?: File;
  onInitialFileConsumed?: () => void;
}) {
  const { history, push, undo, redo, reset } = useProjectHistory(kind);
  const project = history.present,
    projectRef = useRef(project);
  projectRef.current = project;
  const assets = useRef(new Map<string, LoadedAsset>());
  const [assetVersion, setAssetVersion] = useState(0),
    [selected, setSelected] = useState<string>(),
    [time, setTime] = useState(0),
    [playing, setPlaying] = useState(false),
    [preparingAudio, setPreparingAudio] = useState(false);
  const [status, setStatus] = useState(
      "Open a local file to begin. The original source will not be overwritten.",
    ),
    [error, setError] = useState(false),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(0);
  const [savedSnapshot, setSavedSnapshot] = useState(() =>
    JSON.stringify(project),
  );
  const dirty = JSON.stringify(project) !== savedSnapshot;
  useEffect(() => {
    onDirtyChange(dirty || busy);
    if (!dirty && !busy) return;
    const unload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [dirty, busy, onDirtyChange]);
  const [format, setFormat] = useState(
      kind === "image" ? "image/png" : kind === "audio" ? "wav" : "webm",
    ),
    [formats, setFormats] = useState<{ value: string; label: string }[]>([]),
    [quality, setQuality] = useState(1),
    [bitrate, setBitrate] = useState(4000000),
    [ratio, setRatio] = useState(false),
    [timelineTool, setTimelineTool] = useState<"select" | "razor">("select"),
    [panel, setPanel] = useState("transform");
  const [frameFormat, setFrameFormat] = useState("image/png");
  const [cropRatioPreset, setCropRatioPreset] = useState("free");
  const [customCropRatio, setCustomCropRatio] = useState({
    width: 1,
    height: 1,
  });
  const [exportSource, setExportSource] = useState<string>();
  const primarySource = assets.current.get(exportSource ?? "")?.asset;
  const exportCopySource = originalExport(
    project,
    [...assets.current.values()].map((a) => a.asset),
    format,
    bitrate,
    quality,
  );
  const applySourceDefaults = (asset: LoadedAsset["asset"]) => {
    setExportSource(asset.id);
    setFormat(sourceFormat(asset));
    setBitrate(asset.videoBitrate ?? 4000000);
    setQuality(1);
  };
  const [magnet, setMagnet] = useState(() => {
    try {
      return localStorage.getItem("sevitools-magnet") !== "off";
    } catch {
      return true;
    }
  });
  const [previewZoom, setPreviewZoom] = useState(1);
  const [stageWidth, setStageWidth] = useState(960);
  useEffect(() => {
    try {
      localStorage.setItem("sevitools-magnet", magnet ? "on" : "off");
    } catch {}
  }, [magnet]);
  const [compare, setCompare] = useState<{ before: string; after: string }>();
  const canvas = useRef<HTMLCanvasElement>(null),
    fileInput = useRef<HTMLInputElement>(null),
    clock = useRef(new PreviewClock()),
    sequentialPreview = useRef(new SequentialPreviewFrames()),
    cancelJob = useRef<(() => void) | undefined>(undefined);
  const previewPanel = useRef<HTMLElement>(null);
  const previewStage = useRef<HTMLDivElement>(null);
  const [stageHeight, setStageHeight] = useState(540);
  const [previewHeight, setPreviewHeight] = useState<number>();
  useEffect(() => {
    const element = previewPanel.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setPreviewHeight(element.getBoundingClientRect().height),
    );
    observer.observe(element);
    const stage = previewStage.current;
    const stageObserver = new ResizeObserver(([entry]) => {
      setStageHeight(Math.max(1, entry.contentRect.height));
      setStageWidth(Math.max(1, entry.contentRect.width));
    });
    if (stage) stageObserver.observe(stage);
    return () => {
      observer.disconnect();
      stageObserver.disconnect();
    };
  }, []);
  const clip = project.clips.find((c) => c.id === selected),
    loaded = clip ? assets.current.get(clip.assetId) : undefined;
  const [audioSelection, setAudioSelection] = useState<
    AudioSelection & { key: string }
  >();
  const [audioRangeAction, setAudioRangeAction] =
    useState<AudioRangeAction>("keep");
  const audioSelectionKey = `${clip?.id}:${clip?.in}:${clip?.out}`;
  const selection: AudioSelection =
    audioSelection?.key === audioSelectionKey
      ? audioSelection
      : { start: clip?.in ?? 0, end: clip?.out ?? 0 };
  const changeAudioSelection = (next: AudioSelection) =>
    setAudioSelection({ ...next, key: audioSelectionKey });
  const cropPresetDraft = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!clip || !loaded || clip.kind !== "image") {
      setCropRatioPreset("free");
      cropPresetDraft.current = undefined;
      return;
    }
    if (cropPresetDraft.current) {
      setCropRatioPreset(cropPresetDraft.current);
      cropPresetDraft.current = undefined;
      return;
    }
    const aspect =
      (clip.crop.width * loaded.asset.width) /
      (clip.crop.height * loaded.asset.height);
    const presets: [string, number][] = [
      ["1/1", 1],
      ["4/3", 4 / 3],
      ["3/2", 3 / 2],
      ["16/9", 16 / 9],
      ["9/16", 9 / 16],
    ];
    const preset = presets.find(
      ([, value]) => Math.abs(value - aspect) < 0.005,
    );
    if (preset) setCropRatioPreset(preset[0]);
    else if (clip.crop.width === 1 && clip.crop.height === 1)
      setCropRatioPreset("free");
    else {
      const width = clip.crop.width * loaded.asset.width;
      const height = clip.crop.height * loaded.asset.height;
      const scale = Math.min(1, 1000 / Math.max(width, height));
      setCustomCropRatio({ width: width * scale, height: height * scale });
      setCropRatioPreset("custom");
    }
  }, [
    clip?.id,
    clip?.crop.x,
    clip?.crop.y,
    clip?.crop.width,
    clip?.crop.height,
    clip?.kind,
    loaded?.asset.width,
    loaded?.asset.height,
  ]);
  useEffect(() => {
    if (
      (selected || kind === "audio") &&
      !project.clips.some((c) => c.id === selected)
    )
      setSelected(project.clips[0]?.id);
  }, [project, selected, kind]);
  const announce = (message: string, isError = false) => {
    setStatus(message);
    setError(isError);
  };
  const pause = useCallback(() => {
    clock.current.pause();
    setPlaying(false);
    setPreparingAudio(false);
  }, []);
  const commit = useCallback(
    (next: Project) => {
      pause();
      push(next);
    },
    [pause, push],
  );
  const update = (patch: Partial<Clip>) => {
    if (clip) commit(editClip(project, clip.id, patch));
  };
  const applySelection = () => {
    if (!clip) return;
    const next = applyAudioRange(
      project,
      clip.id,
      selection.start,
      selection.end,
      audioRangeAction,
    );
    if (next === project) return;
    commit(next);
    setTime(Math.min(clip.start, duration(next)));
    announce(
      audioRangeAction === "keep"
        ? "Selection extracted in this clip. Other clips are unchanged. Undo is available."
        : "Selection deleted and the gap closed inside this clip. Other clips are unchanged. Undo is available.",
    );
  };
  const updateImageCrop = (crop: Clip["crop"]) => {
    if (!clip || !loaded || clip.kind !== "image") return;
    const width = Math.max(1, Math.round(crop.width * loaded.asset.width));
    const height = Math.max(1, Math.round(crop.height * loaded.asset.height));
    commit({
      ...editClip(project, clip.id, {
        crop,
        transform: { ...clip.transform, x: 0, y: 0, width, height },
      }),
      width,
      height,
    });
  };
  const setCropAspect = (value: string, customAspect?: number) => {
    cropPresetDraft.current = undefined;
    setCropRatioPreset(value);
    if (value === "free" || !clip || !loaded) return;
    if (value === "custom" && customAspect === undefined) return;
    const aspect =
      value === "custom"
        ? (customAspect ?? customCropRatio.width / customCropRatio.height)
        : (() => {
            const [width, height] = value.split("/").map(Number);
            return width / height;
          })();
    if (!Number.isFinite(aspect) || aspect <= 0) return;
    if (value === "custom")
      setCustomCropRatio((r) => ({
        width: Number.isFinite(r.width) && r.width > 0 ? r.width : 1,
        height: Number.isFinite(r.height) && r.height > 0 ? r.height : 1,
      }));
    const crop = cropToAspect(
      clip.crop,
      loaded.asset.width,
      loaded.asset.height,
      aspect,
    );
    if (
      crop.x !== clip.crop.x ||
      crop.y !== clip.crop.y ||
      crop.width !== clip.crop.width ||
      crop.height !== clip.crop.height
    )
      cropPresetDraft.current = value;
    updateImageCrop(crop);
  };
  const split = (id: string, splitTime: number) => {
    const current = projectRef.current;
    const next = splitClip(current, id, splitTime);
    if (next !== current) {
      commit(next);
      setSelected(id);
    } else {
      const c = current.clips.find((c) => c.id === id);
      if (c && splitTime > c.start && splitTime < c.start + c.out - c.in)
        announce(
          `Clip limit reached (${LIMITS.clips}). Remove a clip before splitting.`,
        );
    }
  };
  const transform = (patch: Partial<Transform>) => {
    if (!clip) return;
    const t = { ...clip.transform, ...patch };
    if (ratio && patch.width !== undefined)
      t.height = (t.width * clip.transform.height) / clip.transform.width;
    if (ratio && patch.height !== undefined)
      t.width = (t.height * clip.transform.width) / clip.transform.height;
    update({ transform: t });
  };
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancelJob.current?.();
      void clock.current.dispose();
      sequentialPreview.current.reset();
      disposeAssets(assets.current);
    };
  }, []);
  const timeRef = useRef(time);
  timeRef.current = time;
  useEditorPreview({
    project,
    playing,
    assetVersion,
    time,
    timeRef,
    setTime,
    canvas,
    clock,
    sequentialPreview,
    assets,
    announce,
  });
  useEffect(() => {
    let valid = true;
    void (async () => {
      if (kind === "image") {
        const probe = document.createElement("canvas");
        probe.width = 1;
        probe.height = 1;
        const options = ["image/png", "image/jpeg", "image/webp"]
          .filter((t) => probe.toDataURL(t).startsWith(`data:${t}`))
          .map((t) => ({ value: t, label: t.split("/")[1].toUpperCase() }));
        if (valid) setFormats(options);
      } else {
        try {
          const options = await availableFormats(project, bitrate);
          if (valid) {
            setFormats(options);
          }
        } catch {
          if (valid) setFormats([]);
        }
      }
    })();
    return () => {
      valid = false;
    };
  }, [kind, project.width, project.height, project.clips, bitrate]);
  const { importFile, importFiles } = useEditorImport({
    kind,
    projectRef,
    assets,
    busy,
    dirty,
    mounted,
    fileInput,
    initialFile,
    onInitialFileConsumed,
    announce,
    pause,
    reset,
    applySourceDefaults,
    commit,
    setSelected,
    setAssetVersion,
    setBusy,
    seek: (seconds) => {
      setTime(seconds);
      clock.current.seek(seconds);
    },
  });
  async function togglePlay() {
    if (playing || preparingAudio) {
      pause();
      if (preparingAudio)
        announce("Audio preparation cancelled. Your edits are unchanged.");
      return;
    }
    try {
      const from = time >= duration(project) ? 0 : time;
      const started = await clock.current.play(
        project,
        assets.current,
        from,
        () => setPlaying(false),
        (progress) => {
          setPreparingAudio(true);
          announce(
            `Preparing pitch preview locally · ${Math.round(progress * 100)}%. You can cancel preparation.`,
          );
        },
      );
      if (started) {
        setPreparingAudio(false);
        setPlaying(true);
        announce("Playing audio preview locally.");
      }
    } catch {
      setPreparingAudio(false);
      announce(
        "Audio preview could not start. Check browser audio and local WebAssembly support, then try again.",
        true,
      );
    }
  }
  async function seek(t: number) {
    const wasPlaying = playing;
    pause();
    clock.current.seek(t);
    setTime(t);
    if (wasPlaying) {
      const started = await clock.current.play(
        project,
        assets.current,
        t,
        () => setPlaying(false),
        (progress) => {
          setPreparingAudio(true);
          announce(
            `Preparing pitch preview locally · ${Math.round(progress * 100)}%. You can cancel preparation.`,
          );
        },
      );
      setPreparingAudio(false);
      if (started) setPlaying(true);
    }
  }
  async function exportImage(extract = false) {
    setBusy(true);
    announce(
      extract
        ? "Decoding the frame at this timestamp…"
        : "Composing output pixels…",
    );
    try {
      if (!extract && exportCopySource) {
        download(exportCopySource.file, exportCopySource.name);
        announce(
          "Export complete · identical source copy, no re-encoding (lossless).",
        );
        return;
      }
      if (!extract && !formats.some((o) => o.value === format))
        throw new Error(
          "The source format encoder is unavailable. Choose another export format explicitly.",
        );
      if (project.width * project.height > LIMITS.imagePixels)
        throw new Error("Image output is limited to 16 megapixels.");
      const mime = extract ? frameFormat : format;
      const p = {
        ...project,
        background:
          mime === "image/jpeg" && project.background === "transparent"
            ? "#ffffff"
            : project.background,
      };
      const output = document.createElement("canvas");
      await paint(output, p, assets.current, time, true);
      const blob = await canvasBlob(output, mime, quality);
      download(
        blob,
        `sevitools-${extract ? `frame-${time.toFixed(3)}` : "image"}.${mime.split("/")[1]}`,
      );
      announce(
        `Export complete · ${(blob.size / 1024).toFixed(1)} KiB. ${extract ? "Source frame at or before the playhead." : ""}`,
      );
    } catch (e) {
      announce(e instanceof Error ? e.message : "Export failed.", true);
    } finally {
      setBusy(false);
    }
  }
  async function reverseVideo() {
    if (busy || cancelJob.current || clip?.kind !== "video" || !loaded) return;
    pause();
    setBusy(true);
    setProgress(0);
    let replacement: LoadedAsset | undefined,
      added = false,
      cancelled = false;
    try {
      const snapshot = project;
      applyReversedAsset(snapshot, clip.id, clip.assetId);
      if (assets.current.size >= LIMITS.assets)
        throw Error(
          "Reverse needs one free asset slot. The project limit is 12 assets.",
        );
      const withAudio =
        !!clip.link &&
        snapshot.clips.some((c) => c.kind === "audio" && c.link === clip.link);
      const pcm = withAudio ? loaded.pcm : undefined;
      if (withAudio && !pcm)
        throw Error("Linked audio is unavailable. Nothing was reversed.");
      if (
        pcm &&
        Math.ceil((clip.out - clip.in + 0.1) * pcm.rate) *
          pcm.channels.length *
          4 +
          pcmBytes(assets.current) >
          LIMITS.pcmBytes
      )
        throw Error(
          "Reverse would exceed the 96 MiB decoded audio budget. Trim a shorter range.",
        );
      announce(
        "Reversing video locally. Your original clips stay unchanged until processing completes.",
      );
      const job = startVideoReverse(
        { file: loaded.asset.file, start: clip.in, end: clip.out, pcm },
        (p) => {
          if (mounted.current) {
            setProgress(p);
            announce(`Reversing video locally · ${Math.round(p * 100)}%`);
          }
        },
      );
      cancelJob.current = () => {
        cancelled = true;
        job.cancel();
      };
      const blob = await job.promise;
      if (cancelled || !mounted.current)
        throw new DOMException(
          "Reverse cancelled. The clips are unchanged.",
          "AbortError",
        );
      announce("Loading reversed video locally…");
      replacement = await loadAsset(
        new File(
          [blob],
          `${loaded.asset.name.replace(/\.[^.]+$/, "")}-reversed.webm`,
          { type: "video/webm" },
        ),
        pcmBytes(assets.current),
      );
      if (cancelled || !mounted.current)
        throw new DOMException(
          "Reverse cancelled. The clips are unchanged.",
          "AbortError",
        );
      if (projectRef.current !== snapshot)
        throw Error(
          "The project changed while reversing. The result was not applied.",
        );
      const next = applyReversedAsset(snapshot, clip.id, replacement.asset.id);
      assets.current.set(replacement.asset.id, replacement);
      added = true;
      projectRef.current = next;
      commit(next);
      setAssetVersion((v) => v + 1);
      applySourceDefaults(replacement.asset);
      clock.current.seek(clip.start);
      timeRef.current = clip.start;
      setTime(clip.start);
      announce(
        `Video reversed${withAudio ? " with linked audio" : "; unlinked audio is unchanged"}. Original source and Undo remain available.`,
      );
    } catch (error) {
      if (mounted.current)
        announce(
          error instanceof Error
            ? error.message
            : "Reverse failed. The clips are unchanged.",
          !(error instanceof DOMException && error.name === "AbortError"),
        );
    } finally {
      if (replacement && !added) {
        replacement.input?.dispose();
        replacement.image?.close();
      }
      cancelJob.current = undefined;
      if (mounted.current) setBusy(false);
    }
  }
  async function exportMedia() {
    pause();
    setBusy(true);
    setProgress(0);
    const started = performance.now();
    announce("Local export Worker is running…");
    try {
      if (exportCopySource) {
        download(exportCopySource.file, exportCopySource.name);
        announce(
          "Export complete · identical source copy, no re-encoding (lossless).",
        );
        return;
      }
      if (!formats.some((o) => o.value === format))
        throw new Error(
          "The source format encoder is unavailable. Explicitly choose another export format.",
        );
      const job = startExport(
        {
          project,
          assets: [...assets.current.values()].map((a) => a.asset),
          pcm: pcmMap(assets.current),
          format: format as ExportFormat,
          bitrate,
        },
        setProgress,
      );
      cancelJob.current = job.cancel;
      const result = await job.promise;
      if (result.blob) download(result.blob, `sevitools-mix.${format}`);
      else if (result.temp) {
        const a = document.createElement("a");
        a.href = `./__sevitools_export/${result.temp}?name=sevitools-mix.${format}`;
        a.download = `sevitools-mix.${format}`;
        a.click();
      }
      announce(
        `Export complete · ${(result.size / 1048576).toFixed(2)} MiB · ${((performance.now() - started) / 1000).toFixed(2)} s.`,
      );
    } catch (e) {
      announce(e instanceof Error ? e.message : "Export failed.", true);
    } finally {
      cancelJob.current = undefined;
      setBusy(false);
    }
  }
  async function compareImages() {
    let before: string | undefined;
    let after: string | undefined;
    try {
      const original = document.createElement("canvas");
      const result = document.createElement("canvas");
      const c = project.clips.find((c) => c.kind === "image");
      if (!c) return;
      const a = assets.current.get(c.assetId)!;
      original.width = a.asset.width;
      original.height = a.asset.height;
      original.getContext("2d")!.drawImage(a.image!, 0, 0);
      await paint(result, project, assets.current, time, true);
      const [beforeBlob, afterBlob] = await Promise.all([
        canvasBlob(original, "image/png"),
        canvasBlob(result, "image/png"),
      ]);
      if (!mounted.current) return;
      before = URL.createObjectURL(beforeBlob);
      after = URL.createObjectURL(afterBlob);
      setCompare({ before, after });
    } catch {
      if (before) URL.revokeObjectURL(before);
      if (after) URL.revokeObjectURL(after);
      if (mounted.current) announce("Could not create the comparison.", true);
    }
  }
  const closeCompare = () => setCompare(undefined);
  async function save() {
    try {
      await saveProject(
        project,
        [...assets.current.values()].map((a) => a.asset),
      );
      setSavedSnapshot(JSON.stringify(project));
      announce(
        "Project and source copies are saved in this browser. The browser may clear its cache.",
      );
    } catch {
      announce("Local save failed; storage quota may be full.", true);
    }
  }
  async function restore() {
    if (
      dirty &&
      !confirm("Restore the saved project and discard unsaved changes?")
    )
      return;
    setBusy(true);
    pause();
    const fresh = new Map<string, LoadedAsset>();
    try {
      const saved = await restoreProject();
      if (!saved) throw new Error("No saved project is available.");
      if (saved.project.kind !== kind)
        throw new Error(
          `The saved project is a ${saved.project.kind} project. Open the matching editor.`,
        );
      for (const a of saved.assets) {
        const l = await loadAsset(a.file, pcmBytes(fresh));
        l.asset.id = a.id;
        fresh.set(a.id, l);
      }
      disposeAssets(assets.current);
      assets.current = fresh;
      const source = saved.project.clips
        .map((c) => fresh.get(c.assetId)?.asset)
        .find((a) => a && a.kind !== "audio");
      if (source) applySourceDefaults(source);
      const restored = normalizeTracks(saved.project);
      reset(restored);
      setSavedSnapshot(JSON.stringify(restored));
      setSelected(saved.project.clips[0]?.id);
      setAssetVersion((v) => v + 1);
      setTime(0);
      clock.current.seek(0);
      announce("Local project restored.");
    } catch (e) {
      disposeAssets(fresh);
      announce(e instanceof Error ? e.message : "Restore failed.", true);
    } finally {
      setBusy(false);
    }
  }
  const drag = useTransformDrag({
    clip,
    busy,
    pause,
    canvas,
    project,
    projectRef,
    ratio,
    time,
    magnet,
    assets,
    commit,
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        busy ||
        e.defaultPrevented ||
        e.isComposing ||
        target.closest(
          'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]',
        ) ||
        document.querySelector("dialog[open]")
      )
        return;
      const key = e.key.toLowerCase(),
        command = e.ctrlKey || e.metaKey;
      if (command && !e.altKey) {
        if (key === "z" || key === "y") {
          e.preventDefault();
          pause();
          if (key === "y" || e.shiftKey) redo();
          else undo();
        } else if (key === "s") {
          e.preventDefault();
          if (!e.repeat) void save();
        } else if (key === "o") {
          e.preventDefault();
          if (!e.repeat) fileInput.current?.click();
        } else if (key === "b" && kind !== "image" && clip) {
          e.preventDefault();
          if (!e.repeat) split(clip.id, time);
        } else if (key === "e" && e.shiftKey) {
          e.preventDefault();
          if (!e.repeat && project.clips.length)
            void (kind === "image" ? exportImage() : exportMedia());
        }
        return;
      }
      if (command || e.altKey) return;
      if (key === "escape" && drag.cancelActiveDrag()) {
        e.preventDefault();
      } else if (key === "s" && !e.repeat) {
        e.preventDefault();
        setMagnet((v) => !v);
      } else if (key === "r" && !e.repeat && kind !== "audio") {
        e.preventDefault();
        setRatio((v) => !v);
      } else if (kind !== "image" && key === "c" && !e.repeat) {
        e.preventDefault();
        setTimelineTool("razor");
      } else if (kind !== "image" && key === "v" && !e.repeat) {
        e.preventDefault();
        setTimelineTool("select");
      } else if (
        (key === "delete" || key === "backspace") &&
        clip &&
        !e.repeat
      ) {
        e.preventDefault();
        commit(removeClip(project, clip.id));
      } else if (key === "m" && clip?.kind === "audio" && !e.repeat) {
        e.preventDefault();
        update({ muted: !clip.muted });
      } else if (kind !== "image" && project.clips.length) {
        if (
          key === " " &&
          (!target.closest("button, a, summary") ||
            target.closest(".timeline-clip"))
        ) {
          e.preventDefault();
          if (!e.repeat) void togglePlay();
        } else if (key === "k") {
          e.preventDefault();
          pause();
        } else if (key === "j" || key === "l") {
          e.preventDefault();
          void seek(
            clamp(
              time + (key === "j" ? -1 : 1) * (e.shiftKey ? 5 : 1),
              0,
              duration(project),
            ),
          );
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });
  return (
    <div className="editor">
      <EditorHeader
        kind={kind}
        title={title}
        onBack={onBack}
        busy={busy}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        undo={() => {
          pause();
          undo();
        }}
        redo={() => {
          pause();
          redo();
        }}
        canSave={project.clips.length > 0}
        save={save}
        canExport={
          project.clips.length > 0 &&
          Boolean(
            exportCopySource ||
            formats.some((option) => option.value === format),
          )
        }
        exportFile={() => (kind === "image" ? exportImage() : exportMedia())}
      />
      <input
        ref={fileInput}
        className="sr-only"
        type="file"
        aria-label="Choose local media files"
        accept={
          kind === "image"
            ? "image/png,image/jpeg,image/webp"
            : kind === "audio"
              ? "audio/*"
              : "video/*,audio/*,image/*"
        }
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importFile(f);
        }}
      />
      <div className="editor-grid">
        <AssetPanel
          kind={kind}
          assets={assets.current}
          busy={busy}
          onImport={() => fileInput.current?.click()}
          onRestore={restore}
        />
        <section
          className="preview-panel panel"
          ref={previewPanel}
          aria-label="Media preview"
        >
          <header className="panel-head">
            <span>
              {kind === "audio" ? "Audio waveform" : "Preview"}{" "}
              <small>
                {kind === "audio"
                  ? "Full source · select a range"
                  : `${project.width} × ${project.height} px`}
              </small>
            </span>
            {kind !== "audio" || project.clips.length > 0 ? (
              <PreviewZoom
                kind={kind}
                zoom={previewZoom}
                setZoom={setPreviewZoom}
                disabled={!project.clips.length}
              />
            ) : (
              <span className="mono">{time.toFixed(3)} s</span>
            )}
          </header>
          <div
            ref={previewStage}
            className={`preview-stage ${kind === "audio" ? "audio-stage" : ""} ${project.clips.length ? "has-media" : ""}`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!busy && e.dataTransfer.files[0])
                void importFile(e.dataTransfer.files[0]);
            }}
          >
            {!project.clips.length ? (
              <div className="empty-preview">
                <div className="empty-icon">
                  <Upload size={30} strokeWidth={1.2} />
                </div>
                <h2>Start with your own file.</h2>
                <p>
                  Drop a file here or open one from your device.
                  <br />
                  Nothing is uploaded.
                </p>
                <Button
                  variant="primary"
                  onClick={() => fileInput.current?.click()}
                  disabled={busy}
                >
                  <FolderOpen size={17} />
                  Open a local file
                </Button>
                <small>
                  {kind === "image"
                    ? "PNG, JPEG, WebP"
                    : kind === "video"
                      ? "Video + audio · decoder checked on import"
                      : "Mono / stereo · up to 180 seconds"}
                </small>
              </div>
            ) : kind === "audio" ? (
              clip && loaded ? (
                <AudioWaveform
                  key={audioSelectionKey}
                  loaded={loaded}
                  clip={clip}
                  selection={selection}
                  time={time}
                  width={stageWidth * previewZoom}
                  disabled={busy}
                  onChange={changeAudioSelection}
                />
              ) : (
                <p className="muted-text">
                  Select an audio clip in the timeline to edit its range.
                </p>
              )
            ) : (
              <PreviewCanvas
                project={project}
                projectRef={projectRef}
                clip={clip}
                busy={busy}
                ratio={ratio}
                canvas={canvas}
                stageWidth={stageWidth}
                stageHeight={stageHeight}
                zoom={previewZoom}
                drag={drag}
                pause={pause}
                transform={transform}
                commit={commit}
              />
            )}
          </div>
          {clip && clip.kind !== "audio" && drag.activeTransform && (
            <div
              className="preview-coverage"
              role="status"
              title="Only media bounds are covered. Transparent areas inside the source file remain transparent."
            >
              {coversFrame(drag.activeTransform, project.width, project.height)
                ? "Frame covered by media"
                : "Frame is not covered by media"}
            </div>
          )}
          <PreviewTransport
            kind={kind}
            magnet={magnet}
            setMagnet={setMagnet}
            disabled={!project.clips.length || busy}
            busy={busy}
            duration={duration(project)}
            time={time}
            playing={playing}
            preparingAudio={preparingAudio}
            compareImages={compareImages}
            togglePlay={togglePlay}
            pause={pause}
            seek={seek}
          />
        </section>
        {kind !== "image" && (
          <Timeline
            project={project}
            assets={assets.current}
            selected={selected}
            time={time}
            onFileDrop={(files, destination) =>
              void importFiles(files, destination)
            }
            onSelect={(id) => {
              pause();
              setSelected(id);
            }}
            onSeek={(t) => {
              pause();
              clock.current.seek(t);
              timeRef.current = t;
              setTime(t);
            }}
            onMove={(id, start, track) =>
              commit(
                editClip(project, id, {
                  start: Math.min(
                    180 -
                      (project.clips.find((c) => c.id === id)!.out -
                        project.clips.find((c) => c.id === id)!.in),
                    start,
                  ),
                  ...(track === undefined ? {} : { track }),
                }),
              )
            }
            onAddTrack={(kind) => commit(addTrack(project, kind))}
            onTrackChange={(kind, number, patch) =>
              commit(editTrack(project, kind, number, patch))
            }
            magnet={magnet}
            disabled={busy}
            onTrim={(id, patch) => commit(editClip(project, id, patch))}
            onSplit={split}
            toolMode={timelineTool}
            onToolModeChange={setTimelineTool}
          />
        )}
        <EditorInspector
          kind={kind}
          clip={clip}
          previewHeight={previewHeight}
          panel={panel}
          setPanel={setPanel}
          busy={busy}
          actions={
            kind !== "image" &&
            clip && (
              <ClipActions
                clip={clip}
                project={project}
                time={time}
                busy={busy}
                split={split}
                unlink={() => commit(unlinkClip(project, clip.id))}
                onDelete={() => {
                  commit(removeClip(project, clip.id));
                  setSelected(undefined);
                }}
                reverseVideo={reverseVideo}
              />
            )
          }
          edit={
            clip ? (
              <>
                {kind === "audio" && (
                  <AudioRangeControls
                    clip={clip}
                    selection={selection}
                    audioRangeAction={audioRangeAction}
                    setAudioRangeAction={setAudioRangeAction}
                    changeAudioSelection={changeAudioSelection}
                    seek={seek}
                    atClipLimit={project.clips.length >= LIMITS.clips}
                    applySelection={applySelection}
                  />
                )}
                {clip.kind !== "audio" && (
                  <VisualClipControls
                    kind={kind}
                    clip={clip}
                    busy={busy}
                    ratio={ratio}
                    setRatio={setRatio}
                    transform={transform}
                    update={update}
                    imageCrop={
                      kind === "image" && loaded
                        ? {
                            preset: cropRatioPreset,
                            custom: customCropRatio,
                            setCustom: setCustomCropRatio,
                            setAspect: setCropAspect,
                          }
                        : undefined
                    }
                    changeCrop={(crop) =>
                      kind === "image"
                        ? updateImageCrop(crop)
                        : update({ crop })
                    }
                  />
                )}
                {kind !== "image" && (
                  <ClipTimingControls
                    clip={clip}
                    sourceDuration={loaded?.asset.duration}
                    update={update}
                  />
                )}
              </>
            ) : (
              <p className="muted-text small">
                Select a clip to edit its media. All controls are available on
                mobile and desktop.
              </p>
            )
          }
          output={
            <ExportSettings
              project={project}
              primarySource={primarySource}
              copyEligible={Boolean(exportCopySource)}
              format={format}
              formats={formats}
              onFormat={setFormat}
              quality={quality}
              onQuality={setQuality}
              bitrate={bitrate}
              onBitrate={setBitrate}
              commit={commit}
            />
          }
          frame={
            kind === "video" &&
            project.clips.some((item) => item.kind === "video") && (
              <div className="frame-export">
                <h3>Extract frame</h3>
                <SelectField
                  label="Frame format"
                  value={frameFormat}
                  onChange={setFrameFormat}
                  options={[
                    { value: "image/png", label: "PNG" },
                    { value: "image/jpeg", label: "JPEG" },
                  ]}
                />
                <Button disabled={busy} onClick={() => void exportImage(true)}>
                  <ImageIcon size={16} />
                  Save frame at {time.toFixed(3)}s
                </Button>
                <small>
                  Source frame at or before this timestamp, with the actual
                  composition. Single frame only; no batch extraction.
                </small>
              </div>
            )
          }
        />
      </div>
      {project.clips.length > 0 && (
        <LocalMediaTools
          project={project}
          assets={assets}
          clip={clip}
          loaded={loaded}
          assetVersion={assetVersion}
          setAssetVersion={setAssetVersion}
          busy={busy}
          setBusy={setBusy}
          time={time}
          pause={pause}
          commit={commit}
          announce={announce}
          mounted={mounted}
          setSelected={setSelected}
          applySourceDefaults={applySourceDefaults}
        />
      )}
      <div className={`editor-status ${error ? "error" : ""}`} role="status">
        <span>{error ? "!" : "✓"}</span>
        {status}
        {busy && cancelJob.current && (
          <>
            <progress value={progress} max={1} />
            <Button onClick={() => cancelJob.current?.()}>
              <X size={16} />
              Cancel
            </Button>
          </>
        )}
      </div>
      <EditorShortcuts kind={kind} />
      {compare && (
        <ImageComparison
          before={compare.before}
          after={compare.after}
          onClose={closeCompare}
        />
      )}
    </div>
  );
}
