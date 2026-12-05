import {
  useEffect,
  useRef,
  type Dispatch,
  type SetStateAction,
  type RefObject,
} from "react";
import {
  appendClips,
  createProject,
  makeClip,
  normalizeTracks,
  uid,
  type Kind,
  type Project,
} from "../core/project";
import {
  disposeAssets,
  LIMITS,
  loadAsset,
  pcmBytes,
  type LoadedAsset,
} from "../media/assets";
import type { TimelineDropTarget } from "./timeline/Timeline";

export function useEditorImport({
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
  seek,
  setBusy,
}: {
  kind: Kind;
  projectRef: RefObject<Project>;
  assets: RefObject<Map<string, LoadedAsset>>;
  busy: boolean;
  dirty: boolean;
  mounted: RefObject<boolean>;
  fileInput: RefObject<HTMLInputElement | null>;
  initialFile?: File;
  onInitialFileConsumed?: () => void;
  announce: (message: string, error?: boolean) => void;
  pause: () => void;
  reset: (project: Project) => void;
  applySourceDefaults: (asset: LoadedAsset["asset"]) => void;
  commit: (project: Project) => void;
  setSelected: (clip: string) => void;
  setAssetVersion: Dispatch<SetStateAction<number>>;
  seek: (seconds: number) => void;
  setBusy: (busy: boolean) => void;
}) {
  const initialImport = useRef(false);
  useEffect(() => {
    if (!initialFile || initialImport.current) return;
    initialImport.current = true;
    void importFile(initialFile).finally(onInitialFileConsumed);
  }, [initialFile]);
  const importing = useRef(false);
  async function importFile(file: File) {
    await importFiles([file]);
  }
  async function importFiles(files: File[], destination?: TimelineDropTarget) {
    if (busy || importing.current || !files.length) return;
    if (
      kind === "image" &&
      projectRef.current.clips.length &&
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
        reset(p);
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
      seek(destination?.start ?? 0);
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
  return { importFile, importFiles };
}
