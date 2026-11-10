import { useCallback, useEffect, useRef, useState } from "react";
import {
  Upload,
  Undo2,
  Redo2,
  Download,
  Move,
  RotateCcw,
  Play,
  Pause,
  Scissors,
  Trash2,
  Unlink,
  Save,
  FolderOpen,
  Image as ImageIcon,
  SlidersHorizontal,
  ArrowLeft,
  X,
  Magnet,
  ZoomIn,
  ZoomOut,
  FlipHorizontal,
  FlipVertical,
} from "lucide-react";
import {
  createProject,
  makeClip,
  editClip,
  splitClip,
  unlinkClip,
  removeClip,
  historyPush,
  historyUndo,
  historyRedo,
  duration,
  uid,
  clamp,
  appendClips,
  normalizeTracks,
  addTrack,
  editTrack,
  clipTrack,
  type Clip,
  type Project,
  type Transform,
  type History,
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
import {
  paint,
  PreviewClock,
  SequentialPreviewFrames,
  canvasBlob,
  download,
} from "../media/preview";
import {
  availableFormats,
  startExport,
  type ExportFormat,
} from "../media/export";
import { saveProject, restoreProject } from "../core/storage";
import {
  Button,
  NumberField,
  RangeField,
  Switch,
  SelectField,
  IconButtonGroup,
  SegmentedControl,
  BeforeAfterCompare,
} from "./primitives";
import { Timeline, Waveform, type TimelineDropTarget } from "./Timeline";
import {
  snapMove,
  snapResize,
  snapAngle,
  resizeFromDelta,
  coversFrame,
  type FrameContact,
  type Guide,
  type ResizeHandle,
} from "../core/snapping";
import { visualClips } from "../core/render";
import { sourceFormat, originalExport } from "../core/export-settings";
import MiragePanel from "./MiragePanel";
import SelfiePanel from "./SelfiePanel";
import SpeechPanel from "./SpeechPanel";
import TimecodeField from "./TimecodeField";
import { cropToAspect } from "../core/image-crop";
import { applyAudioRange, type AudioRangeAction } from "../core/audio-range";
import AudioWaveform, { type AudioSelection } from "./AudioWaveform";
import { applyReversedAsset } from "../core/video-reverse";
import { startVideoReverse } from "../media/video-reverse";

const resizeHandles: {
  handle: ResizeHandle;
  label: string;
  x: number;
  y: number;
}[] = [
  { handle: "nw", label: "top left", x: 0, y: 0 },
  { handle: "n", label: "top", x: 50, y: 0 },
  { handle: "ne", label: "top right", x: 100, y: 0 },
  { handle: "e", label: "right", x: 100, y: 50 },
  { handle: "se", label: "bottom right", x: 100, y: 100 },
  { handle: "s", label: "bottom", x: 50, y: 100 },
  { handle: "sw", label: "bottom left", x: 0, y: 100 },
  { handle: "w", label: "left", x: 0, y: 50 },
];

export default function Editor({
  kind,
  tool,
  onBack,
  onDirtyChange,
  initialFile,
  onInitialFileConsumed,
}: {
  kind: Kind;
  tool: string;
  onBack: () => void;
  onDirtyChange: (dirty: boolean) => void;
  initialFile?: File;
  onInitialFileConsumed?: () => void;
}) {
  const [history, setHistory] = useState<History<Project>>(() => ({
    past: [],
    present: createProject(kind),
    future: [],
  }));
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
    [panel, setPanel] = useState(
      tool === "compress" || tool === "convert" ? "export" : "transform",
    );
  const [frameFormat, setFrameFormat] = useState("image/png");
  const [cropRatioPreset, setCropRatioPreset] = useState("free");
  const [customCropRatio, setCustomCropRatio] = useState({
    width: 1,
    height: 1,
  });
  const [exportSource, setExportSource] = useState<string>();
  const primarySource = assets.current.get(exportSource ?? "")?.asset;
  const preferredFormat = primarySource
    ? sourceFormat(primarySource)
    : undefined;
  const exportCopySource = originalExport(
    project,
    [...assets.current.values()].map((a) => a.asset),
    format,
    bitrate,
    quality,
  );
  const formatOptions = formats.some((o) => o.value === format)
    ? formats
    : [
        {
          value: format,
          label: `${format} · ${exportCopySource ? "original copy only" : "encoder unavailable"}`,
        },
        ...formats,
      ];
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
  const [guides, setGuides] = useState<Guide[]>([]),
    [angleSnap, setAngleSnap] = useState<number>();
  const [contacts, setContacts] = useState<FrameContact[]>([]);
  const [previewZoom, setPreviewZoom] = useState(1),
    previewZoomRef = useRef(1);
  const [previewZoomDraft, setPreviewZoomDraft] = useState("100");
  const cancelPreviewZoomCommit = useRef(false);
  const updatePreviewZoom = (next: number | ((zoom: number) => number)) => {
    const value =
      typeof next === "function" ? next(previewZoomRef.current) : next;
    previewZoomRef.current = value;
    setPreviewZoom(value);
    setPreviewZoomDraft(String(Math.round(value * 100)));
  };
  // Shrink only fit preview enough to keep media controls inside the stage.
  const previewScale = previewZoom === 1 ? 0.94 : previewZoom;
  const [stageWidth, setStageWidth] = useState(960);
  useEffect(() => {
    try {
      localStorage.setItem("sevitools-magnet", magnet ? "on" : "off");
    } catch {}
  }, [magnet]);
  const [compare, setCompare] = useState<{ before: string; after: string }>();
  const compareDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = compareDialog.current;
    if (!compare || !dialog) return;
    const returnFocus = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      returnFocus?.focus();
      URL.revokeObjectURL(compare.before);
      URL.revokeObjectURL(compare.after);
    };
  }, [compare]);
  const canvas = useRef<HTMLCanvasElement>(null),
    fileInput = useRef<HTMLInputElement>(null),
    clock = useRef(new PreviewClock()),
    sequentialPreview = useRef(new SequentialPreviewFrames()),
    cancelJob = useRef<(() => void) | undefined>(undefined);
  const previewPanel = useRef<HTMLElement>(null);
  const previewStage = useRef<HTMLDivElement>(null);
  const [stageHeight, setStageHeight] = useState(540);
  const inspectorScroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    inspectorScroll.current?.scrollTo(0, 0);
  }, [panel, selected]);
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
  const isFitPreview = previewZoom === 1;
  useEffect(() => {
    setPreviewZoomDraft(String(Math.round(previewZoom * 100)));
  }, [previewZoom]);
  const commitPreviewZoom = () => {
    if (cancelPreviewZoomCommit.current) {
      cancelPreviewZoomCommit.current = false;
      return;
    }
    if (!previewZoomDraft.trim()) {
      setPreviewZoomDraft(String(Math.round(previewZoomRef.current * 100)));
      return;
    }
    const value = Number(previewZoomDraft);
    if (!Number.isFinite(value)) {
      setPreviewZoomDraft(String(Math.round(previewZoomRef.current * 100)));
      return;
    }
    updatePreviewZoom(Math.min(4, Math.max(0.1, Math.round(value) / 100)));
  };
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
      setHistory((h) => historyPush(h, next));
    },
    [pause],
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
  const adjustment = (
    key: "brightness" | "contrast" | "saturation" | "grayscale",
    value: number,
  ) => {
    if (!clip) return;
    const adjustments = {
      brightness: 100,
      contrast: 0,
      saturation: 0,
      grayscale: 0,
      ...clip.adjustments,
      [key]: value,
    };
    update({
      adjustments:
        adjustments.brightness === 100 &&
        adjustments.contrast === 0 &&
        adjustments.saturation === 0 &&
        adjustments.grayscale === 0
          ? undefined
          : adjustments,
    });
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
  const initialImport = useRef(false);
  useEffect(() => {
    if (!initialFile || initialImport.current) return;
    initialImport.current = true;
    void importFile(initialFile).finally(onInitialFileConsumed);
  }, [initialFile]);
  const timeRef = useRef(time);
  timeRef.current = time;
  const renderTime = playing ? -1 : time;
  const requestPreview = useRef<() => void>(() => {});
  useEffect(() => {
    let stopped = false,
      raf = 0,
      rendering = false,
      pending = false;
    const render = async () => {
      if (stopped || (project.kind !== "audio" && !canvas.current)) return;
      if (rendering) {
        pending = true;
        return;
      }
      cancelAnimationFrame(raf);
      rendering = true;
      const t = playing ? clock.current.time : timeRef.current;
      if (playing) setTime(t);
      try {
        if (project.kind !== "audio")
          await paint(
            canvas.current!,
            project,
            assets.current,
            t,
            false,
            () => !stopped,
            playing
              ? (clip, asset, source) =>
                  sequentialPreview.current.get(clip, asset, source)
              : undefined,
          );
      } catch {
        if (!stopped)
          announce("Preview decoding failed. Try another timestamp.", true);
      }
      rendering = false;
      if (!stopped && (playing || pending)) {
        pending = false;
        raf = requestAnimationFrame(render);
      }
    };
    const resume = () => {
      if (document.visibilityState !== "hidden") void render();
    };
    // Keep one decode running while scrubbing. Coalesce pointer updates instead
    // of abandoning every frame before it can reach the preview.
    const request = () => {
      if (rendering) pending = true;
      else {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(render);
      }
    };
    requestPreview.current = request;
    const contextLost = (e: Event) => e.preventDefault();
    const element = canvas.current;
    window.addEventListener("focus", resume);
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", resume);
    element?.addEventListener("contextlost", contextLost);
    element?.addEventListener("contextrestored", resume);
    void render();
    return () => {
      stopped = true;
      if (requestPreview.current === request) requestPreview.current = () => {};
      cancelAnimationFrame(raf);
      window.removeEventListener("focus", resume);
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", resume);
      element?.removeEventListener("contextlost", contextLost);
      element?.removeEventListener("contextrestored", resume);
    };
  }, [project, playing, assetVersion]);
  useEffect(() => {
    requestPreview.current();
  }, [renderTime]);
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
  const importing = useRef(false);
  async function importFile(file: File) {
    await importFiles([file]);
  }
  async function importFiles(files: File[], destination?: TimelineDropTarget) {
    if (busy || importing.current || !files.length) return;
    if (
      kind === "image" &&
      project.clips.length &&
      dirty &&
      !confirm("Replace the image and discard unsaved changes?")
    ) {
      if (fileInput.current) fileInput.current.value = "";
      return;
    }
    importing.current = true;
    pause();
    setBusy(true);
    let start = destination?.start ?? 0;
    let imported = 0;
    const failures: string[] = [];
    try {
      for (const file of files) {
        if (!mounted.current) break;
        announce(
          `Reading file ${imported + failures.length + 1} of ${files.length} on this device…`,
        );
        try {
          start = await insertFile(
            file,
            destination ? { ...destination, start } : undefined,
          );
          if (!mounted.current) break;
          imported++;
        } catch (e) {
          if (!mounted.current) break;
          failures.push(
            e instanceof Error ? e.message : "Could not open the file.",
          );
        }
      }
      if (!mounted.current) return;
      if (files.length > 1)
        announce(
          `${imported} files imported · ${failures.length} failed. ${failures[0] ?? "Files were placed in order, with no upload."}`,
          failures.length > 0,
        );
      else if (failures.length) announce(failures[0], true);
    } finally {
      importing.current = false;
      if (mounted.current) setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }
  async function insertFile(file: File, destination?: TimelineDropTarget) {
    let a: LoadedAsset | undefined;
    let added = false;
    try {
      const current = projectRef.current;
      if (assets.current.size >= LIMITS.assets)
        throw new Error("Initial limit: 12 assets per project.");
      if (current.clips.length >= LIMITS.clips)
        throw new Error("Initial limit: 24 clips per project.");
      a = await loadAsset(file, pcmBytes(assets.current));
      if (!mounted.current)
        throw new DOMException("Import cancelled.", "AbortError");
      const additionalClips =
        a.asset.kind === "video" && a.asset.hasAudio ? 2 : 1;
      if (
        kind !== "image" &&
        current.clips.length + additionalClips > LIMITS.clips
      ) {
        throw Error(
          "The project limit is 24 clips. A video with linked audio needs two slots.",
        );
      }
      if (
        (kind === "image" && a.asset.kind !== "image") ||
        (kind === "audio" && a.asset.kind !== "audio")
      ) {
        throw new Error(
          `Use an ${kind === "image" ? "image" : "audio"} file in this editor.`,
        );
      }
      if (
        destination &&
        (a.asset.kind === "audio" ? "audio" : "video") !== destination.kind
      )
        throw new Error(
          `Drop this ${a.asset.kind} file onto ${a.asset.kind === "audio" ? "an audio" : "a video"} track. Existing clips are unchanged.`,
        );
      if (
        destination &&
        destination.start + a.asset.duration > LIMITS.seconds + 0.000001
      )
        throw new Error(
          "The dropped clip would exceed the 180-second timeline limit. Drop it earlier; the source was not trimmed.",
        );
      let p = current;
      if (kind === "image") {
        disposeAssets(assets.current);
        p = {
          ...createProject(kind),
          width: a.asset.width,
          height: a.asset.height,
        };
        setHistory({ past: [], present: p, future: [] });
      }
      if (
        kind === "image" ||
        (![...assets.current.values()].some(
          (item) => item.asset.kind === "video",
        ) &&
          a.asset.kind === "video")
      )
        applySourceDefaults(a.asset);
      if (!p.clips.length && a.asset.kind !== "audio" && kind !== "image") {
        p = {
          ...p,
          width: a.asset.width,
          height: a.asset.height,
        };
      }
      const fit =
        a.asset.kind === "audio"
          ? 1
          : Math.min(p.width / a.asset.width, p.height / a.asset.height);
      const c = makeClip(
        a.asset.id,
        a.asset.kind,
        a.asset.duration,
        a.asset.width * fit || p.width,
        a.asset.height * fit || p.height,
      );
      c.transform.x = (p.width - c.transform.width) / 2;
      c.transform.y = (p.height - c.transform.height) / 2;
      if (destination) {
        c.start = destination.start;
        c.track = destination.track;
      }
      const additions = [c];
      if (a.asset.kind === "video" && a.asset.hasAudio) {
        const link = uid();
        c.link = link;
        additions.push({
          ...makeClip(a.asset.id, "audio", a.asset.duration),
          link,
          ...(destination
            ? { start: destination.start, track: destination.track }
            : {}),
        });
      }
      const next = destination
        ? normalizeTracks({ ...p, clips: [...p.clips, ...additions] })
        : appendClips(p, additions);
      if (next === p)
        throw new Error("No free track is available for this import.");
      assets.current.set(a.asset.id, a);
      added = true;
      projectRef.current = next;
      commit(next);
      setSelected(c.id);
      setTime(destination?.start ?? 0);
      clock.current.seek(destination?.start ?? 0);
      setAssetVersion((v) => v + 1);
      announce(`${a.asset.name} is ready. Processed locally, with no upload.`);
      return c.start + c.out - c.in;
    } finally {
      if (a && !added) {
        a.image?.close();
        a.input?.dispose();
      }
    }
  }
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
      setHistory({ past: [], present: restored, future: [] });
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
  const drag = useRef<{
      x: number;
      y: number;
      t: Transform;
      mode: "move" | "resize" | "rotate";
      handle: ResizeHandle;
      pointerId: number;
      clip: string;
      latest: Transform;
    } | null>(null),
    [liveTransform, setLiveTransform] = useState<Transform>();
  const activeTransform = liveTransform ?? clip?.transform;
  const begin = (
    e: React.PointerEvent<HTMLElement>,
    mode: "move" | "resize" | "rotate",
    handle: ResizeHandle = "se",
  ) => {
    if (!clip || busy || drag.current || e.button !== 0) return;
    // At small preview scales, 44px hit areas can overlap. The nearest visible
    // handle wins, not whichever button happened to paint last.
    if (mode === "resize") {
      const handles = [
        ...(e.currentTarget.parentElement?.querySelectorAll<HTMLElement>(
          "[data-resize-handle]",
        ) ?? []),
      ];
      let distance = Infinity;
      for (const element of handles) {
        const bounds = element.getBoundingClientRect();
        const next = Math.hypot(
          e.clientX - bounds.x - bounds.width / 2,
          e.clientY - bounds.y - bounds.height / 2,
        );
        if (next < distance) {
          distance = next;
          handle = element.dataset.resizeHandle as ResizeHandle;
        }
      }
    }
    e.preventDefault();
    e.stopPropagation();
    pause();
    if (
      e.currentTarget.hasPointerCapture(e.pointerId) ||
      e.nativeEvent.isTrusted
    )
      e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      t: clip.transform,
      mode,
      handle,
      pointerId: e.pointerId,
      clip: clip.id,
      latest: clip.transform,
    };
  };
  const dragMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId || !canvas.current) return;
    e.stopPropagation();
    const r = canvas.current.getBoundingClientRect(),
      dx = ((e.clientX - d.x) * project.width) / r.width,
      dy = ((e.clientY - d.y) * project.height) / r.height;
    let t = { ...d.t };
    if (d.mode === "move") {
      t.x += e.shiftKey && Math.abs(dy) > Math.abs(dx) ? 0 : dx;
      t.y += e.shiftKey && Math.abs(dx) >= Math.abs(dy) ? 0 : dy;
    } else if (d.mode === "resize") {
      t = resizeFromDelta(
        d.t,
        dx,
        dy,
        ratio || e.shiftKey,
        d.handle,
        e.shiftKey,
      );
    } else {
      const cx = r.left + ((d.t.x + d.t.width / 2) / project.width) * r.width,
        cy = r.top + ((d.t.y + d.t.height / 2) / project.height) * r.height;
      t.rotation =
        d.t.rotation +
        ((Math.atan2(e.clientY - cy, e.clientX - cx) -
          Math.atan2(d.y - cy, d.x - cx)) *
          180) /
          Math.PI;
      if (e.shiftKey) t.rotation = Math.round(t.rotation / 15) * 15;
    }
    const others = visualClips(project, time)
      .filter((c) => c.id !== d.clip)
      .map((c) => c.transform);
    setGuides([]);
    setContacts([]);
    setAngleSnap(undefined);
    if (magnet && !e.altKey) {
      if (d.mode === "rotate") {
        const angle = snapAngle(t.rotation);
        if (angle !== t.rotation) setAngleSnap(angle);
        t.rotation = angle;
      } else {
        const result =
          d.mode === "move"
            ? snapMove(
                t,
                project.width,
                project.height,
                others,
                (6 * project.width) / r.width,
                (6 * project.height) / r.height,
              )
            : snapResize(
                t,
                project.width,
                project.height,
                others,
                (6 * project.width) / r.width,
                (6 * project.height) / r.height,
                ratio || e.shiftKey,
                d.handle,
                e.shiftKey,
              );
        t = result.transform;
        setGuides(result.guides);
        if ("contacts" in result)
          setContacts(result.contacts as FrameContact[]);
        if (d.mode === "move" && e.shiftKey) {
          if (Math.abs(dx) >= Math.abs(dy)) {
            t.y = d.t.y;
            setGuides(result.guides.filter((g) => g.axis === "x"));
          } else {
            t.x = d.t.x;
            setGuides(result.guides.filter((g) => g.axis === "y"));
          }
        }
      }
    }
    d.latest = t;
    setLiveTransform(t);
    const p = editClip(projectRef.current, d.clip, { transform: t });
    void paint(canvas.current, p, assets.current, time);
  };
  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (drag.current?.pointerId !== e.pointerId) return;
    e.stopPropagation();
    if (drag.current)
      commit(
        editClip(projectRef.current, drag.current.clip, {
          transform: drag.current.latest,
        }),
      );
    drag.current = null;
    setLiveTransform(undefined);
    setGuides([]);
    setContacts([]);
    setAngleSnap(undefined);
  };
  const cancelDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (drag.current?.pointerId !== e.pointerId) return;
    e.stopPropagation();
    drag.current = null;
    setLiveTransform(undefined);
    setGuides([]);
    setContacts([]);
    setAngleSnap(undefined);
    if (canvas.current)
      void paint(canvas.current, projectRef.current, assets.current, time);
  };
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
          setHistory((h) =>
            key === "y" || e.shiftKey ? historyRedo(h) : historyUndo(h),
          );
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
      if (key === "escape" && drag.current) {
        e.preventDefault();
        drag.current = null;
        setLiveTransform(undefined);
        setGuides([]);
        setContacts([]);
        setAngleSnap(undefined);
        if (canvas.current)
          void paint(canvas.current, project, assets.current, time);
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
      <header className="editor-title">
        <div className="title-row">
          <Button variant="ghost" aria-label="Back to tools" onClick={onBack}>
            <ArrowLeft size={18} />
          </Button>
          <div>
            <div className="eyebrow">
              LOCAL WORKSPACE / {kind.toUpperCase()}
            </div>
            <h1>
              {kind === "image"
                ? "Image editor"
                : kind === "video"
                  ? "Video editor"
                  : "Audio studio"}
            </h1>
          </div>
        </div>
        <div className="editor-actions">
          <IconButtonGroup label="History">
            <Button
              variant="ghost"
              aria-label="Undo"
              disabled={!history.past.length || busy}
              onClick={() => {
                pause();
                setHistory(historyUndo);
              }}
            >
              <Undo2 size={18} />
            </Button>
            <Button
              variant="ghost"
              aria-label="Redo"
              disabled={!history.future.length || busy}
              onClick={() => {
                pause();
                setHistory(historyRedo);
              }}
            >
              <Redo2 size={18} />
            </Button>
          </IconButtonGroup>
          <Button
            aria-label="Save project"
            disabled={busy || !project.clips.length}
            onClick={() => void save()}
          >
            <Save size={17} />
            <span>Save</span>
          </Button>
          <Button
            variant="primary"
            aria-label="Export file"
            disabled={
              busy ||
              !project.clips.length ||
              (!exportCopySource && !formats.some((o) => o.value === format))
            }
            onClick={() =>
              void (kind === "image" ? exportImage() : exportMedia())
            }
          >
            <Download size={17} />
            Export file
          </Button>
        </div>
      </header>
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
        <aside className="assets-panel panel">
          <header className="panel-head">
            Local assets{" "}
            <span className="mono">
              {assets.current.size.toString().padStart(2, "0")}
            </span>
          </header>
          <div className="asset-content">
            <Button onClick={() => fileInput.current?.click()} disabled={busy}>
              <Upload size={17} />
              Import {kind === "video" ? "media" : "file"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => void restore()}
              disabled={busy}
            >
              <FolderOpen size={16} />
              Restore project
            </Button>
            {[...assets.current.values()].map((a) => (
              <div className="asset-row" key={a.asset.id}>
                <span className="asset-type">{a.asset.kind.toUpperCase()}</span>
                <strong>{a.asset.name}</strong>
                <small className="mono">
                  {a.asset.kind === "image"
                    ? `${a.asset.width} × ${a.asset.height} px`
                    : `${a.asset.duration.toFixed(2)} s`}{" "}
                  · {(a.asset.file.size / 1048576).toFixed(2)} MiB
                </small>
                <Waveform loaded={a} />
              </div>
            ))}
            <p className="small muted-text">
              Source files remain intact. Edits are saved as instructions and do
              not overwrite files.
            </p>
          </div>
        </aside>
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
              <div
                className="preview-zoom"
                role="group"
                aria-label="Zoom preview"
              >
                <Button
                  variant="ghost"
                  aria-label="Zoom out preview"
                  title={
                    kind === "audio"
                      ? "Zoom out waveform; audio is unchanged"
                      : "Zoom out preview; export dimensions do not change"
                  }
                  disabled={!project.clips.length || previewZoom <= 0.1}
                  onClick={() =>
                    updatePreviewZoom((z) => Math.max(0.1, z / 1.5))
                  }
                >
                  <ZoomOut size={16} />
                </Button>
                <label className="preview-zoom-field">
                  <span className="sr-only">Preview zoom (%)</span>
                  <input
                    type="number"
                    aria-label="Preview zoom (%)"
                    min={10}
                    max={400}
                    step={1}
                    value={previewZoomDraft}
                    disabled={!project.clips.length}
                    onChange={(e) => setPreviewZoomDraft(e.target.value)}
                    onBlur={commitPreviewZoom}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                      if (e.key === "Escape") {
                        cancelPreviewZoomCommit.current = true;
                        setPreviewZoomDraft(
                          String(Math.round(previewZoomRef.current * 100)),
                        );
                        e.currentTarget.blur();
                      }
                    }}
                  />
                  <span aria-hidden="true">%</span>
                </label>
                <Button
                  variant="ghost"
                  aria-label="Fit preview"
                  title="Fit preview to the available area"
                  disabled={!project.clips.length}
                  onClick={() => {
                    updatePreviewZoom(1);
                  }}
                >
                  Fit
                </Button>
                <Button
                  variant="ghost"
                  aria-label="Zoom in preview"
                  title={
                    kind === "audio"
                      ? "Zoom in waveform; audio is unchanged"
                      : "Zoom in preview; export dimensions do not change"
                  }
                  disabled={!project.clips.length || previewZoom >= 4}
                  onClick={() => updatePreviewZoom((z) => Math.min(4, z * 1.5))}
                >
                  <ZoomIn size={16} />
                </Button>
              </div>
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
              <div
                className={`preview-workspace ${isFitPreview ? "is-fit" : ""}`}
                style={{
                  width: Math.max(
                    stageWidth,
                    Math.min(
                      stageWidth,
                      (Math.min(540, stageHeight) * project.width) /
                        project.height,
                    ) * previewScale,
                  ),
                  height: Math.max(
                    stageHeight,
                    Math.min(
                      (stageWidth * project.height) / project.width,
                      Math.min(540, stageHeight),
                    ) * previewScale,
                  ),
                }}
              >
                <div
                  className="canvas-frame"
                  style={{
                    aspectRatio: `${project.width}/${project.height}`,
                    width:
                      Math.min(
                        stageWidth,
                        (Math.min(540, stageHeight) * project.width) /
                          project.height,
                      ) * previewScale,
                  }}
                >
                  <canvas ref={canvas} aria-label="Media composition preview" />
                  {contacts.length > 0 && (
                    <svg
                      className="frame-contacts"
                      viewBox={`0 0 ${project.width} ${project.height}`}
                      preserveAspectRatio="none"
                      aria-label="Media edge touches the frame corner"
                    >
                      {contacts.map((c, i) => (
                        <g key={i}>
                          <line
                            x1={c.from.x}
                            y1={c.from.y}
                            x2={c.to.x}
                            y2={c.to.y}
                            vectorEffect="non-scaling-stroke"
                          />
                          <circle
                            cx={c.corner.x}
                            cy={c.corner.y}
                            r={
                              (5 * project.width) /
                              (Math.min(
                                stageWidth,
                                (Math.min(540, stageHeight) * project.width) /
                                  project.height,
                              ) *
                                previewScale)
                            }
                            vectorEffect="non-scaling-stroke"
                          />
                        </g>
                      ))}
                    </svg>
                  )}
                  {contacts.length > 0 && (
                    <span className="frame-contact-label">
                      Snap edge → frame corner
                    </span>
                  )}
                  {guides.map((g, i) => (
                    <div
                      key={i}
                      className={`snap-guide snap-guide-${g.axis}`}
                      style={
                        g.axis === "x"
                          ? { left: `${(g.value / project.width) * 100}%` }
                          : { top: `${(g.value / project.height) * 100}%` }
                      }
                    >
                      <span>
                        Snap {g.axis.toUpperCase()} {g.value.toFixed(1)} px
                      </span>
                    </div>
                  ))}
                  {angleSnap !== undefined && (
                    <span className="snap-angle">Snap {angleSnap}°</span>
                  )}
                  {clip && clip.kind !== "audio" && activeTransform && (
                    <div
                      className={`transform-box ${isFitPreview ? "is-fit" : ""}`}
                      style={{
                        left: `${(activeTransform.x / project.width) * 100}%`,
                        top: `${(activeTransform.y / project.height) * 100}%`,
                        width: `${(activeTransform.width / project.width) * 100}%`,
                        height: `${(activeTransform.height / project.height) * 100}%`,
                        transform: `rotate(${activeTransform.rotation}deg)`,
                      }}
                      onPointerCancel={cancelDrag}
                      onLostPointerCapture={cancelDrag}
                    >
                      <button
                        type="button"
                        className="transform-move"
                        aria-label="Move media with the arrow keys"
                        disabled={busy}
                        onPointerDown={(e) => begin(e, "move")}
                        onPointerMove={dragMove}
                        onPointerUp={endDrag}
                        onKeyDown={(e) => {
                          if (busy) return;
                          const delta = e.shiftKey ? 10 : 1;
                          if (
                            [
                              "ArrowLeft",
                              "ArrowRight",
                              "ArrowUp",
                              "ArrowDown",
                            ].includes(e.key)
                          ) {
                            e.preventDefault();
                            transform({
                              x:
                                clip.transform.x +
                                (e.key === "ArrowRight"
                                  ? delta
                                  : e.key === "ArrowLeft"
                                    ? -delta
                                    : 0),
                              y:
                                clip.transform.y +
                                (e.key === "ArrowDown"
                                  ? delta
                                  : e.key === "ArrowUp"
                                    ? -delta
                                    : 0),
                            });
                          }
                        }}
                      />
                      {resizeHandles.map(({ handle, label, x, y }) => (
                        <button
                          type="button"
                          key={handle}
                          data-resize-handle={handle}
                          className={`transform-handle resize-handle resize-${handle}`}
                          aria-label={`Resize media ${label}`}
                          style={{ left: `${x}%`, top: `${y}%` }}
                          onPointerDown={(e) => begin(e, "resize", handle)}
                          onPointerMove={dragMove}
                          onPointerUp={endDrag}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (
                              busy ||
                              ![
                                "ArrowLeft",
                                "ArrowRight",
                                "ArrowUp",
                                "ArrowDown",
                              ].includes(e.key)
                            )
                              return;
                            e.preventDefault();
                            pause();
                            const delta = e.shiftKey ? 10 : 1;
                            const t = resizeFromDelta(
                              clip.transform,
                              e.key === "ArrowRight"
                                ? delta
                                : e.key === "ArrowLeft"
                                  ? -delta
                                  : 0,
                              e.key === "ArrowDown"
                                ? delta
                                : e.key === "ArrowUp"
                                  ? -delta
                                  : 0,
                              ratio || e.shiftKey,
                              handle,
                              e.shiftKey,
                            );
                            commit(
                              editClip(projectRef.current, clip.id, {
                                transform: t,
                              }),
                            );
                          }}
                        >
                          <span />
                        </button>
                      ))}
                      <button
                        className="transform-handle rotate-handle"
                        aria-label="Rotate media"
                        onPointerDown={(e) => begin(e, "rotate")}
                        onPointerMove={dragMove}
                        onPointerUp={endDrag}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (
                            busy ||
                            ![
                              "ArrowLeft",
                              "ArrowRight",
                              "ArrowUp",
                              "ArrowDown",
                            ].includes(e.key)
                          )
                            return;
                          e.preventDefault();
                          pause();
                          transform({
                            rotation:
                              clip.transform.rotation +
                              (e.shiftKey ? 10 : 1) *
                                (["ArrowRight", "ArrowDown"].includes(e.key)
                                  ? 1
                                  : -1),
                          });
                        }}
                      >
                        <RotateCcw size={14} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          {clip && clip.kind !== "audio" && activeTransform && (
            <div
              className="preview-coverage"
              role="status"
              title="Only media bounds are covered. Transparent areas inside the source file remain transparent."
            >
              {coversFrame(activeTransform, project.width, project.height)
                ? "Frame covered by media"
                : "Frame is not covered by media"}
            </div>
          )}
          <div className="preview-toolbar">
            <Button
              className="magnet-button icon-button"
              variant={magnet ? "secondary" : "ghost"}
              aria-label="Magnet"
              aria-pressed={magnet}
              aria-keyshortcuts="S"
              onClick={() => setMagnet((v) => !v)}
              title={`Magnet ${magnet ? "on" : "off"} (S). Hold Alt to bypass while dragging.`}
              disabled={busy}
            >
              <Magnet size={16} />
            </Button>
            {kind === "image" ? (
              <>
                <span className="small muted-text">
                  <Move size={15} /> Move · resize · rotate
                </span>
                <Button
                  variant="ghost"
                  disabled={!project.clips.length || busy}
                  onClick={() => void compareImages()}
                >
                  Compare
                </Button>
              </>
            ) : (
              <>
                <Button
                  className="icon-button"
                  aria-label={
                    preparingAudio
                      ? "Cancel audio preparation"
                      : playing
                        ? "Pause"
                        : "Play"
                  }
                  title={
                    preparingAudio
                      ? "Cancel audio preparation"
                      : playing
                        ? "Pause (Space)"
                        : "Play (Space)"
                  }
                  disabled={!project.clips.length || busy}
                  onClick={() => void togglePlay()}
                >
                  {playing || preparingAudio ? (
                    <Pause size={17} />
                  ) : (
                    <Play size={17} />
                  )}
                </Button>
                <TimecodeField
                  value={time}
                  max={duration(project)}
                  disabled={!project.clips.length || busy}
                  onChange={(t) => void seek(t)}
                  onFocus={pause}
                />
                <input
                  aria-label="Seek timeline"
                  type="range"
                  min={0}
                  max={duration(project) || 1}
                  step={0.001}
                  value={time}
                  disabled={!project.clips.length || busy}
                  onChange={(e) => void seek(Number(e.target.value))}
                />
              </>
            )}
          </div>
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
        <aside
          className="inspector panel"
          style={{ height: previewHeight }}
          aria-label="Inspector"
        >
          <header className="panel-head">
            <span>
              <SlidersHorizontal size={16} />
              {kind === "audio" ? "Audio controls" : "Inspector"}
            </span>
            <span className="mono">{clip?.kind.toUpperCase() ?? "—"}</span>
          </header>
          <SegmentedControl
            label="Settings panel"
            items={[
              { value: "transform", label: "Edit" },
              { value: "export", label: "Export" },
            ]}
            value={panel}
            onChange={setPanel}
          />
          <div
            className="inspector-scroll"
            ref={inspectorScroll}
            role="region"
            aria-label="Inspector settings"
            tabIndex={0}
          >
            {kind !== "image" && clip && panel === "transform" && (
              <div
                className="clip-actions"
                role="group"
                aria-label="Selected clip actions"
              >
                <Button
                  disabled={
                    busy ||
                    project.clips.length +
                      project.clips.filter(
                        (c) =>
                          c.id === clip.id ||
                          (clip.link && c.link === clip.link),
                      ).length >
                      LIMITS.clips ||
                    time <= clip.start ||
                    time >= clip.start + clip.out - clip.in
                  }
                  onClick={() => split(clip.id, time)}
                  title="Split at the playhead (Ctrl/Cmd B)"
                >
                  <Scissors size={16} />
                  Split at playhead
                </Button>
                {clip.link && (
                  <Button
                    disabled={busy}
                    onClick={() => commit(unlinkClip(project, clip.id))}
                  >
                    <Unlink size={16} />
                    Unlink audio
                  </Button>
                )}
                {clip.kind === "video" && (
                  <>
                    <Button disabled={busy} onClick={() => void reverseVideo()}>
                      <RotateCcw size={16} />
                      Reverse video
                    </Button>
                    <small>
                      Reverse the trimmed range and any linked audio. Unlinked
                      audio stays unchanged. Creates a local WebM copy at 30
                      fps, up to 1080p / 180 seconds / 48 MiB. Re-encoding may
                      change quality. Uses one asset slot; Undo keeps the
                      original.
                    </small>
                  </>
                )}
                <Button
                  variant="danger"
                  disabled={busy}
                  onClick={() => {
                    commit(removeClip(project, clip.id));
                    setSelected(undefined);
                  }}
                >
                  <Trash2 size={16} />
                  Delete clip
                </Button>
                {clip.link && (
                  <small>
                    Linked tracks move, trim, split, and delete together. Unlink
                    to edit independently.
                  </small>
                )}
                {project.clips.length +
                  project.clips.filter(
                    (c) =>
                      c.id === clip.id || (clip.link && c.link === clip.link),
                  ).length >
                  LIMITS.clips && (
                  <small>
                    Splitting requires an additional clip slot. The project
                    limit is 24 clips; linked pairs need two slots.
                  </small>
                )}
              </div>
            )}
            <fieldset className="inspector-content" disabled={busy}>
              {panel === "transform" ? (
                <>
                  {clip ? (
                    <>
                      {kind === "audio" && (
                        <section
                          className="audio-range-controls"
                          aria-label="Audio selection"
                        >
                          <h3>Range selection</h3>
                          <SegmentedControl
                            label="Selection action"
                            items={[
                              { value: "keep", label: "Extract selection" },
                              { value: "delete", label: "Delete selection" },
                            ]}
                            value={audioRangeAction}
                            onChange={(value) =>
                              setAudioRangeAction(value as AudioRangeAction)
                            }
                          />
                          <div className="field-grid">
                            <NumberField
                              label="Selection start (s)"
                              value={selection.start}
                              min={clip.in}
                              max={
                                selection.end -
                                Math.min(0.01, clip.out - clip.in)
                              }
                              step={0.01}
                              onChange={(start) =>
                                changeAudioSelection({ ...selection, start })
                              }
                            />
                            <NumberField
                              label="Selection end (s)"
                              value={selection.end}
                              min={
                                selection.start +
                                Math.min(0.01, clip.out - clip.in)
                              }
                              max={clip.out}
                              step={0.01}
                              onChange={(end) =>
                                changeAudioSelection({ ...selection, end })
                              }
                            />
                          </div>
                          <Button
                            onClick={() =>
                              void seek(clip.start + selection.start - clip.in)
                            }
                          >
                            Go to selection start
                          </Button>
                          <p className="small muted-text">
                            {audioRangeAction === "keep"
                              ? "Keep only this range in the selected clip, at its current timeline start."
                              : "Remove this range and join the remaining parts of this clip. Other clips do not move."}
                          </p>
                          <Button
                            variant={
                              audioRangeAction === "delete"
                                ? "danger"
                                : "primary"
                            }
                            disabled={
                              !!clip.link ||
                              (audioRangeAction === "keep" &&
                                selection.start === clip.in &&
                                selection.end === clip.out) ||
                              (audioRangeAction === "delete" &&
                                selection.start > clip.in &&
                                selection.end < clip.out &&
                                project.clips.length >= LIMITS.clips)
                            }
                            onClick={applySelection}
                          >
                            Apply selection
                          </Button>
                          {project.clips.length >= LIMITS.clips && (
                            <p className="small muted-text">
                              Middle deletion needs an extra clip slot. The
                              limit is 24 clips.
                            </p>
                          )}
                        </section>
                      )}
                      {clip.kind !== "audio" && (
                        <>
                          <h3>Free transform</h3>
                          <div className="field-grid">
                            <NumberField
                              label="Position X (px)"
                              value={clip.transform.x}
                              onChange={(x) => transform({ x })}
                            />
                            <NumberField
                              label="Position Y (px)"
                              value={clip.transform.y}
                              onChange={(y) => transform({ y })}
                            />
                            <NumberField
                              label="Width (px)"
                              min={1}
                              max={16384}
                              value={clip.transform.width}
                              onChange={(width) => transform({ width })}
                            />
                            <NumberField
                              label="Height (px)"
                              min={1}
                              max={16384}
                              value={clip.transform.height}
                              onChange={(height) => transform({ height })}
                            />
                          </div>
                          <Switch
                            label="Lock aspect ratio"
                            checked={ratio}
                            onChange={setRatio}
                          />
                          <NumberField
                            label="Rotation (°)"
                            value={clip.transform.rotation}
                            step={0.1}
                            min={-36000}
                            max={36000}
                            onChange={(rotation) => transform({ rotation })}
                          />
                          {kind === "image" && clip.kind === "image" && (
                            <div
                              className="image-flip-actions"
                              role="group"
                              aria-label="Flip image"
                            >
                              <Button
                                variant="ghost"
                                aria-label="Flip horizontal"
                                aria-pressed={clip.flipX ?? false}
                                disabled={busy}
                                onClick={() => update({ flipX: !clip.flipX })}
                              >
                                <FlipHorizontal size={16} />
                                <span>Flip horizontal</span>
                              </Button>
                              <Button
                                variant="ghost"
                                aria-label="Flip vertical"
                                aria-pressed={clip.flipY ?? false}
                                disabled={busy}
                                onClick={() => update({ flipY: !clip.flipY })}
                              >
                                <FlipVertical size={16} />
                                <span>Flip vertical</span>
                              </Button>
                            </div>
                          )}
                          {kind === "image" && clip.kind === "image" && (
                            <>
                              <h3>Image adjustments</h3>
                              <RangeField
                                label="Brightness"
                                min={0}
                                max={200}
                                value={clip.adjustments?.brightness ?? 100}
                                unit="%"
                                onChange={(value) =>
                                  adjustment("brightness", value)
                                }
                              />
                              <RangeField
                                label="Contrast"
                                min={0}
                                max={200}
                                value={100 + (clip.adjustments?.contrast ?? 0)}
                                unit="%"
                                onChange={(value) =>
                                  adjustment("contrast", value - 100)
                                }
                              />
                              <RangeField
                                label="Saturation"
                                min={0}
                                max={200}
                                value={
                                  100 + (clip.adjustments?.saturation ?? 0)
                                }
                                unit="%"
                                onChange={(value) =>
                                  adjustment("saturation", value - 100)
                                }
                              />
                              <RangeField
                                label="Grayscale"
                                min={0}
                                max={100}
                                value={clip.adjustments?.grayscale ?? 0}
                                unit="%"
                                onChange={(value) =>
                                  adjustment("grayscale", value)
                                }
                              />
                            </>
                          )}
                          <details>
                            <summary>Source crop area</summary>
                            {kind === "image" && loaded && (
                              <>
                                <SelectField
                                  label="Crop aspect ratio"
                                  value={cropRatioPreset}
                                  onChange={setCropAspect}
                                  options={[
                                    { value: "free", label: "Free" },
                                    { value: "1/1", label: "1:1 · square" },
                                    { value: "4/3", label: "4:3" },
                                    { value: "3/2", label: "3:2" },
                                    { value: "16/9", label: "16:9" },
                                    { value: "9/16", label: "9:16" },
                                    { value: "custom", label: "Custom" },
                                  ]}
                                />
                                <div className="field-grid">
                                  {cropRatioPreset === "custom" && (
                                    <>
                                      <NumberField
                                        label="Custom crop ratio width"
                                        value={customCropRatio.width}
                                        min={0.01}
                                        max={1000}
                                        onChange={(width) => {
                                          const next = {
                                            ...customCropRatio,
                                            width,
                                          };
                                          setCustomCropRatio(next);
                                        }}
                                      />
                                      <NumberField
                                        label="Custom crop ratio height"
                                        value={customCropRatio.height}
                                        min={0.01}
                                        max={1000}
                                        onChange={(height) => {
                                          const next = {
                                            ...customCropRatio,
                                            height,
                                          };
                                          setCustomCropRatio(next);
                                        }}
                                      />
                                      <Button
                                        type="button"
                                        onClick={() =>
                                          setCropAspect(
                                            "custom",
                                            customCropRatio.width /
                                              customCropRatio.height,
                                          )
                                        }
                                      >
                                        Apply custom crop ratio
                                      </Button>
                                    </>
                                  )}
                                </div>
                                <p className="small muted-text">
                                  Applying a preset or custom ratio centers and
                                  trims the current crop, then matches output
                                  dimensions to the crop. Numeric crop bounds
                                  also set the output dimensions. Resize the
                                  output separately in Output canvas.
                                </p>
                              </>
                            )}
                            <div className="field-grid">
                              {(["x", "y", "width", "height"] as const).map(
                                (k) => (
                                  <NumberField
                                    key={k}
                                    label={`Crop ${k} (%)`}
                                    min={
                                      k === "width" || k === "height" ? 0.1 : 0
                                    }
                                    max={100}
                                    value={clip.crop[k] * 100}
                                    onChange={(v) => {
                                      const crop = {
                                        ...clip.crop,
                                        [k]: v / 100,
                                      };
                                      crop.x = clamp(crop.x, 0, 0.999);
                                      crop.y = clamp(crop.y, 0, 0.999);
                                      crop.width = clamp(
                                        crop.width,
                                        0.001,
                                        1 - crop.x,
                                      );
                                      crop.height = clamp(
                                        crop.height,
                                        0.001,
                                        1 - crop.y,
                                      );
                                      if (kind === "image")
                                        updateImageCrop(crop);
                                      else update({ crop });
                                    }}
                                  />
                                ),
                              )}
                            </div>
                          </details>
                        </>
                      )}
                      {kind !== "image" && (
                        <>
                          <h3>Clip timing</h3>
                          <NumberField
                            label={`${clip.kind === "audio" ? "Audio" : "Video"} track`}
                            value={clipTrack(clip)}
                            min={1}
                            max={24}
                            step={1}
                            onChange={(track) => update({ track })}
                          />
                          <NumberField
                            label="Timeline start (s)"
                            value={clip.start}
                            min={0}
                            max={180 - (clip.out - clip.in)}
                            onChange={(start) => update({ start })}
                          />
                          <div className="field-grid">
                            <NumberField
                              label="Source in (s)"
                              value={clip.in}
                              min={0}
                              max={clip.out - 0.01}
                              onChange={(v) => update({ in: v })}
                            />
                            <NumberField
                              label="Source out (s)"
                              value={clip.out}
                              min={clip.in + 0.01}
                              max={loaded?.asset.duration ?? 180}
                              onChange={(out) => update({ out })}
                            />
                          </div>
                          {clip.kind === "audio" && (
                            <>
                              <h3>Pitch</h3>
                              <div className="field-grid">
                                <NumberField
                                  label="Pitch (semitones)"
                                  min={-24}
                                  max={24}
                                  step={1}
                                  value={clip.pitchSemitones ?? 0}
                                  onChange={(pitchSemitones) =>
                                    update({
                                      pitchSemitones:
                                        Math.round(pitchSemitones),
                                    })
                                  }
                                />
                                <NumberField
                                  label="Fine pitch (cents)"
                                  min={-100}
                                  max={100}
                                  step={1}
                                  value={clip.pitchCents ?? 0}
                                  onChange={(pitchCents) =>
                                    update({
                                      pitchCents: Math.round(pitchCents),
                                    })
                                  }
                                />
                              </div>
                              <p className="small muted-text">
                                100 cents = 1 semitone. Tempo and duration stay
                                unchanged. Applies to this clip in preview and
                                export. Pitch preview is prepared locally before
                                playback; extreme shifts may sound processed.
                              </p>
                              <Button
                                disabled={
                                  !(clip.pitchSemitones || clip.pitchCents)
                                }
                                onClick={() =>
                                  update({ pitchSemitones: 0, pitchCents: 0 })
                                }
                              >
                                Reset pitch
                              </Button>
                              <h3>Audio mix</h3>
                              <RangeField
                                label="Volume"
                                min={0}
                                max={2}
                                step={0.01}
                                unit="×"
                                value={clip.gain}
                                onChange={(gain) => update({ gain })}
                              />
                              <Switch
                                label="Mute clip"
                                checked={clip.muted}
                                onChange={(muted) => update({ muted })}
                              />
                              <div className="field-grid">
                                <NumberField
                                  label="Fade-in (s)"
                                  value={clip.fadeIn}
                                  min={0}
                                  max={clip.out - clip.in}
                                  onChange={(fadeIn) => update({ fadeIn })}
                                />
                                <NumberField
                                  label="Fade-out (s)"
                                  value={clip.fadeOut}
                                  min={0}
                                  max={clip.out - clip.in}
                                  onChange={(fadeOut) => update({ fadeOut })}
                                />
                              </div>
                            </>
                          )}
                        </>
                      )}
                    </>
                  ) : (
                    <p className="muted-text small">
                      Select a clip to edit its media. All controls are
                      available on mobile and desktop.
                    </p>
                  )}
                </>
              ) : (
                <>
                  {kind === "audio" ? (
                    <h3>Audio export</h3>
                  ) : (
                    <>
                      <h3>Output canvas</h3>
                      <div className="field-grid">
                        <NumberField
                          label="Output width (px)"
                          value={project.width}
                          min={2}
                          max={
                            kind === "video"
                              ? Math.max(1920, primarySource?.width ?? 0)
                              : 8192
                          }
                          step={kind === "video" ? 2 : 1}
                          onChange={(v) =>
                            commit({
                              ...project,
                              width:
                                Math.round(v / (kind === "video" ? 2 : 1)) *
                                (kind === "video" ? 2 : 1),
                            })
                          }
                        />
                        <NumberField
                          label="Output height (px)"
                          value={project.height}
                          min={2}
                          max={
                            kind === "video"
                              ? Math.max(1080, primarySource?.height ?? 0)
                              : 8192
                          }
                          step={kind === "video" ? 2 : 1}
                          onChange={(v) =>
                            commit({
                              ...project,
                              height:
                                Math.round(v / (kind === "video" ? 2 : 1)) *
                                (kind === "video" ? 2 : 1),
                            })
                          }
                        />
                      </div>
                      <SelectField
                        label="Background"
                        value={project.background}
                        options={[
                          {
                            value: "transparent",
                            label: "Transparent (images)",
                          },
                          { value: "#ffffff", label: "White" },
                          { value: "#000000", label: "Black" },
                        ]}
                        onChange={(background) =>
                          commit({ ...project, background })
                        }
                      />
                    </>
                  )}
                  <SelectField
                    label="Export format"
                    value={format}
                    options={formatOptions}
                    onChange={setFormat}
                    hint={
                      !formats.some((o) => o.value === format)
                        ? "Source format is preserved. Unedited media can be copied; to re-encode, explicitly choose an available encoder. No silent format substitution."
                        : kind === "audio"
                          ? "WAV and supported Ogg encoders process the current mix on this device."
                          : preferredFormat
                            ? "The default follows the source format. Adding media does not change this selection."
                            : "Only formats that pass the codec check are shown."
                    }
                  />
                  {kind === "image" ? (
                    <RangeField
                      label="JPEG / WebP quality"
                      min={0.1}
                      max={1}
                      step={0.01}
                      value={quality}
                      onChange={setQuality}
                    />
                  ) : kind === "video" ? (
                    <SelectField
                      label="Video bitrate"
                      value={String(bitrate)}
                      onChange={(v) => setBitrate(Number(v))}
                      options={[
                        ...(primarySource?.videoBitrate
                          ? [
                              {
                                value: String(primarySource.videoBitrate),
                                label: "Same as video",
                              },
                            ]
                          : []),
                        ...(![
                          1000000,
                          4000000,
                          8000000,
                          primarySource?.videoBitrate,
                        ].includes(bitrate)
                          ? [
                              {
                                value: String(bitrate),
                                label: `${bitrate.toLocaleString("en-US")} bps · custom`,
                              },
                            ]
                          : []),
                        ...[
                          { value: "1000000", label: "1 Mbps · smaller" },
                          { value: "4000000", label: "4 Mbps · balanced" },
                          {
                            value: "8000000",
                            label: "8 Mbps · higher quality",
                          },
                        ].filter(
                          (option) =>
                            Number(option.value) !==
                            primarySource?.videoBitrate,
                        ),
                      ]}
                    />
                  ) : (
                    <p className="small">
                      48 kHz stereo. All active audio is mixed into one track.
                      Peaks above 0 dBFS are clipped; reduce volume to avoid
                      distortion.
                    </p>
                  )}
                  <p className="small muted-text">
                    {kind === "image"
                      ? project.clips.some(
                          (c) =>
                            c.kind === "image" &&
                            (c.crop.x !== 0 ||
                              c.crop.y !== 0 ||
                              c.crop.width !== 1 ||
                              c.crop.height !== 1),
                        )
                        ? "Edited: PNG is lossless for the cropped output pixels; JPEG/WebP remain lossy even at 100% quality. Original compression quality cannot be recovered. JPEG uses a white background for transparency."
                        : "Unedited: identical source copy. Edited: PNG is lossless for the output pixels; JPEG/WebP remain lossy even at 100% quality. Original compression quality cannot be recovered. JPEG uses a white background for transparency."
                      : kind === "audio"
                        ? "Export uses the current timeline, including every active track. Apply a selection in Edit first to extract or delete a range. WAV is uncompressed PCM; Ogg uses lossy Opus at 128 kbps when available."
                        : "Matching bitrate does not guarantee lossless re-encoding. Unedited: identical source copy. Edited: 30 fps video, up to 1920 × 1080; transparency becomes black. Source resolution is never silently reduced."}
                  </p>
                  {kind === "video" && primarySource && (
                    <p className="small muted-text">
                      {primarySource.videoBitrate
                        ? exportCopySource
                          ? "Identical source copy, with no re-encoding (lossless)."
                          : "Same as video follows the source bitrate target; this does not guarantee lossless output after editing. Output bitrate may vary (VBR)."
                        : "The source bitrate could not be read; the 4 Mbps target is a fallback, not the original bitrate."}
                    </p>
                  )}
                </>
              )}
              {kind === "video" &&
                project.clips.some((c) => c.kind === "video") && (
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
                    <Button
                      disabled={busy}
                      onClick={() => void exportImage(true)}
                    >
                      <ImageIcon size={16} />
                      Save frame at {time.toFixed(3)}s
                    </Button>
                    <small>
                      Source frame at or before this timestamp, with the actual
                      composition. Single frame only; no batch extraction.
                    </small>
                  </div>
                )}
            </fieldset>
          </div>
        </aside>
      </div>
      {project.clips.length > 0 && (
        <section className="media-tools panel" aria-label="Local media tools">
          <header className="panel-head">
            Local media tools <small>Optional · processed on this device</small>
          </header>
          <div className="media-tools-grid">
            {kind !== "audio" && project.clips.length > 0 && (
              <MiragePanel
                key={`${project.id}-${assetVersion}`}
                contextKey={`${JSON.stringify(project)}-${time}`}
                disabled={busy}
                onBusyChange={setBusy}
                getImage={async () => {
                  pause();
                  const frame = document.createElement("canvas");
                  await paint(frame, project, assets.current, time);
                  return canvasBlob(frame, "image/png");
                }}
              />
            )}
            {kind === "image" &&
              project.clips.length > 0 &&
              (["selfie", "birefnet"] as const).map((model) => (
                <SelfiePanel
                  key={`${model}-${project.id}`}
                  model={model}
                  contextKey={JSON.stringify(project)}
                  disabled={busy}
                  onBusyChange={setBusy}
                  getImage={async () => {
                    pause();
                    const frame = document.createElement("canvas");
                    await paint(frame, project, assets.current, 0, true);
                    return canvasBlob(frame, "image/png");
                  }}
                  onApply={async (blob) => {
                    if (assets.current.size >= LIMITS.assets)
                      throw Error(
                        "The project limit is 12 assets. Save the PNG separately.",
                      );
                    const a = await loadAsset(
                      new File([blob], `sevitools-${model}.png`, {
                        type: "image/png",
                      }),
                      pcmBytes(assets.current),
                    );
                    assets.current.set(a.asset.id, a);
                    const c = makeClip(
                      a.asset.id,
                      "image",
                      1,
                      a.asset.width,
                      a.asset.height,
                    );
                    commit({ ...project, clips: [c] });
                    setSelected(c.id);
                    applySourceDefaults(a.asset);
                    setAssetVersion((v) => v + 1);
                    announce(
                      "Transparent PNG applied. The original source remains available; Undo is available.",
                    );
                  }}
                />
              ))}
            {kind !== "image" && clip?.kind === "audio" && loaded?.pcm && (
              <SpeechPanel
                key={`speech-${project.id}`}
                disabled={busy}
                contextKey={`${selected}-${JSON.stringify(project)}`}
                onBusyChange={setBusy}
                getAudio={() => {
                  pause();
                  const pcm = loaded.pcm!,
                    frames = pcm.channels[0].length,
                    samples = new Float32Array(frames);
                  for (let i = 0; i < frames; i++) {
                    let sum = 0;
                    for (const channel of pcm.channels) sum += channel[i] ?? 0;
                    samples[i] = sum / pcm.channels.length;
                  }
                  return {
                    samples,
                    rate: pcm.rate,
                    in: clip.in,
                    out: clip.out,
                  };
                }}
                onApply={async (blob) => {
                  if (assets.current.size >= LIMITS.assets)
                    throw Error(
                      "The project limit is 12 assets. Download the WAV separately.",
                    );
                  const a = await loadAsset(
                    new File([blob], "sevitools-speech-16k.wav", {
                      type: "audio/wav",
                    }),
                    pcmBytes(assets.current),
                  );
                  assets.current.set(a.asset.id, a);
                  commit({
                    ...project,
                    clips: project.clips.map((c) =>
                      c.id === clip.id
                        ? {
                            ...c,
                            assetId: a.asset.id,
                          }
                        : c,
                    ),
                  });
                  setAssetVersion((v) => v + 1);
                  announce(
                    "GTCRN applied to the clip. Position, gain, and fades are preserved; the original source and Undo remain available.",
                  );
                }}
              />
            )}
          </div>
        </section>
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
      <section
        className="editor-shortcuts"
        aria-label="Editor keyboard shortcuts"
      >
        <h2>Keyboard shortcuts</h2>
        <p className="small">
          {kind === "audio" ? (
            <>
              Focus a waveform handle and use arrow keys for 0.01-second steps,
              or hold <kbd>Shift</kbd> for 0.1 seconds. <kbd>Home</kbd> and{" "}
              <kbd>End</kbd> reach the clip bounds. <kbd>Escape</kbd> cancels a
              range drag. Exact times, volume, and fades are available in Edit.
            </>
          ) : (
            <>
              Hold <kbd>Shift</kbd> while dragging a resize handle to preserve
              the ratio around the media center. Hold it while moving to
              constrain to one axis, or while rotating to snap to 15°
              increments. On mobile, use Lock aspect ratio and the numeric
              fields. Preview zoom does not change the export.
            </>
          )}
        </p>
        <details>
          <summary>All shortcuts · Ctrl on Windows/Linux, Cmd on macOS</summary>
          <dl>
            <div>
              <dt>
                <kbd>Ctrl/Cmd Z</kbd> / <kbd>Shift Z</kbd>
              </dt>
              <dd>Undo / redo (redo also works with Ctrl/Cmd Y).</dd>
            </div>
            <div>
              <dt>
                <kbd>Ctrl/Cmd S</kbd> / <kbd>O</kbd>
              </dt>
              <dd>Save the local project / import a file.</dd>
            </div>
            <div>
              <dt>
                <kbd>Ctrl/Cmd Shift E</kbd>
              </dt>
              <dd>Export using the current settings.</dd>
            </div>
            {kind !== "audio" ? (
              <>
                <div>
                  <dt>
                    <kbd>S</kbd> / <kbd>R</kbd> / <kbd>Alt</kbd> + drag
                  </dt>
                  <dd>
                    Toggle magnet / lock aspect ratio / temporarily bypass
                    magnet.
                  </dd>
                </div>
              </>
            ) : (
              <div>
                <dt>
                  <kbd>S</kbd> / <kbd>Alt</kbd> + drag
                </dt>
                <dd>
                  Toggle timeline magnet / temporarily bypass timeline snapping.
                </dd>
              </div>
            )}
            {kind !== "audio" && (
              <div>
                <dt>
                  <kbd>Arrow keys</kbd> / <kbd>Shift</kbd> + arrow keys
                </dt>
                <dd>
                  When media/handle is focused: move 1 / 10 px, resize (Shift:
                  ratio + center anchor), rotate 1 / 10°.
                </dd>
              </div>
            )}
            <div>
              <dt>
                <kbd>Delete</kbd> / <kbd>Backspace</kbd>
              </dt>
              <dd>
                Delete the selected clip, including its linked pair. Undo is
                available.
              </dd>
            </div>
            {kind !== "image" && (
              <>
                <div>
                  <dt>
                    <kbd>Space</kbd> / <kbd>K</kbd>
                  </dt>
                  <dd>
                    Play/pause / pause. Space on a focused button still
                    activates that button.
                  </dd>
                </div>
                <div>
                  <dt>
                    <kbd>J</kbd> / <kbd>L</kbd>
                  </dt>
                  <dd>Move backward/forward 1 second, Shift for 5 seconds.</dd>
                </div>
                <div>
                  <dt>
                    <kbd>Ctrl/Cmd B</kbd> / <kbd>M</kbd>
                  </dt>
                  <dd>Split at playhead / mute the selected audio clip.</dd>
                </div>
                <div>
                  <dt>
                    <kbd>C</kbd> / <kbd>V</kbd>
                  </dt>
                  <dd>
                    Razor tool / Selection tool. Click a video or audio clip
                    with Razor to split it.
                  </dd>
                </div>
                <div>
                  <dt>
                    <kbd>Left/right arrows</kbd>
                  </dt>
                  <dd>
                    Focused timeline clip: move 0.1 seconds, Shift for 1 second.
                    Focused trim handle: 0.1 seconds.
                  </dd>
                </div>
              </>
            )}
            <div>
              <dt>
                <kbd>Escape</kbd>
              </dt>
              <dd>
                Cancel a canvas drag or close a dialog. Does not override text
                input.
              </dd>
            </div>
          </dl>
        </details>
      </section>
      {compare && (
        <dialog
          ref={compareDialog}
          className="compare-modal"
          aria-label="Image comparison"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key !== "Tab") return;
            const controls = e.currentTarget.querySelectorAll<HTMLElement>(
              'button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]',
            );
            const first = controls[0],
              last = controls[controls.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last?.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first?.focus();
            }
          }}
          onCancel={(e) => {
            e.preventDefault();
            closeCompare();
          }}
        >
          <div className="panel">
            <header className="panel-head">
              Source / actual result
              <Button
                aria-label="Close comparison"
                variant="ghost"
                onClick={closeCompare}
              >
                <X size={18} />
              </Button>
            </header>
            <BeforeAfterCompare {...compare} />
          </div>
        </dialog>
      )}
    </div>
  );
}
