import type { Dispatch, RefObject, SetStateAction } from "react";
import { makeClip, type Clip, type Project } from "../core/project";
import { LIMITS, loadAsset, pcmBytes, type LoadedAsset } from "../media/assets";
import { canvasBlob } from "../media/encode-canvas";
import { paint } from "../media/preview";
import MiragePanel from "../ui/MiragePanel";
import SelfiePanel from "../ui/SelfiePanel";
import SpeechPanel from "../ui/SpeechPanel";

export function LocalMediaTools({
  project,
  assets,
  clip,
  loaded,
  assetVersion,
  setAssetVersion,
  busy,
  setBusy,
  time,
  pause,
  commit,
  announce,
  mounted,
  setSelected,
  applySourceDefaults,
}: {
  project: Project;
  assets: RefObject<Map<string, LoadedAsset>>;
  clip?: Clip;
  loaded?: LoadedAsset;
  assetVersion: number;
  setAssetVersion: Dispatch<SetStateAction<number>>;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  time: number;
  pause: () => void;
  commit: (project: Project) => void;
  announce: (message: string, error?: boolean) => void;
  mounted: RefObject<boolean>;
  setSelected: (id: string) => void;
  applySourceDefaults: (asset: LoadedAsset["asset"]) => void;
}) {
  const { kind } = project;
  return (
    <section className="media-tools panel" aria-label="Local media tools">
      <header className="panel-head">
        Local media tools <small>Optional · processed on this device</small>
      </header>
      <div className="media-tools-grid">
        {kind !== "audio" && (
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
                if (!mounted.current) {
                  a.image?.close();
                  a.input?.dispose();
                  return;
                }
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
            contextKey={`${clip.id}-${JSON.stringify(project)}`}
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
              if (!mounted.current) {
                a.image?.close();
                a.input?.dispose();
                return;
              }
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
  );
}
