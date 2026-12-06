import { useEffect, useRef, useState } from "react";
import { Button } from "./primitives";
import { hasModel, installModel, removeModel } from "../ai/model-cache";
import { SELFIE } from "../ai/selfie-manifest";
import { segmentPerson, type SelfieResult } from "../ai/selfie";
import { download } from "../media/download";
import { BIREFNET } from "../ai/birefnet-manifest";
import { createBirefnetRunner } from "../ai/birefnet";
export default function SelfiePanel({
  model = "selfie",
  disabled,
  contextKey,
  getImage,
  onBusyChange,
  onApply,
}: {
  model?: "selfie" | "birefnet";
  disabled: boolean;
  contextKey: string;
  getImage: () => Promise<Blob>;
  onBusyChange: (value: boolean) => void;
  onApply: (blob: Blob) => Promise<void>;
}) {
  const general = model === "birefnet",
    manifest = general ? BIREFNET : SELFIE,
    name = general ? "BiRefNet" : "SelfieSegmenter",
    subject = general ? "general objects" : "people",
    size = general ? "116.0" : "11.9";
  const [ready, setReady] = useState(false),
    [pending, setPending] = useState(false),
    [progress, setProgress] = useState(0),
    [status, setStatus] = useState("Model not downloaded."),
    [result, setResult] = useState<SelfieResult>(),
    [url, setURL] = useState<string>();
  const mounted = useRef(true),
    controller = useRef<AbortController | undefined>(undefined),
    birefnetRunner = useRef<
      ReturnType<typeof createBirefnetRunner> | undefined
    >(undefined);
  if (!birefnetRunner.current)
    birefnetRunner.current = createBirefnetRunner();
  useEffect(() => {
    mounted.current = true;
    void hasModel(manifest)
      .then((r) => {
        if (mounted.current) setReady(r);
      })
      .catch(() => {});
    return () => {
      mounted.current = false;
      controller.current?.abort();
      birefnetRunner.current?.dispose();
    };
  }, [manifest]);
  useEffect(() => {
    setResult(undefined);
  }, [contextKey]);
  useEffect(() => {
    if (!result) {
      setURL(undefined);
      return;
    }
    const url = URL.createObjectURL(result.png);
    setURL(url);
    return () => URL.revokeObjectURL(url);
  }, [result]);
  const run = async (action: (signal: AbortSignal) => Promise<void>) => {
    if (controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    setPending(true);
    onBusyChange(true);
    try {
      await action(abort.signal);
    } catch (e) {
      if (mounted.current)
        setStatus(
          abort.signal.aborted
            ? "Processing was canceled."
            : e instanceof Error
              ? e.message
              : `${name} failed.`,
        );
    } finally {
      controller.current = undefined;
      if (mounted.current) {
        setPending(false);
        onBusyChange(false);
      }
    }
  };
  return (
    <section
      className="mirage-panel"
      aria-label={`Local ${subject} background removal`}
    >
      <h3>
        {name} · {subject} background removal
      </h3>
      <p className="small">
        {general
          ? "General-object removal uses the 512-pixel CPU/WASM model. Edges, glass, and small details may be wrong; processing is heavier and has not been tested on physical phones."
          : "For prominent people only, not arbitrary objects. Hair, fingers, and low light may reduce quality."}{" "}
        The PNG uses the current image composition; the original source remains
        available. Model + runtime: {size} MB; memory use exceeds the download
        size.
      </p>
      {!ready ? (
        <Button
          disabled={disabled || pending}
          onClick={() =>
            void run(async (signal) => {
              setProgress(0);
              setStatus("Downloading verified assets…");
              await installModel(manifest, setProgress, signal);
              if (mounted.current) {
                setReady(true);
                setStatus(`${name} cache ready. Inference stays local.`);
              }
            })
          }
        >
          Download {name} · {size} MB
        </Button>
      ) : (
        <>
          <Button
            disabled={disabled || pending}
            onClick={() =>
              void run(async (signal) => {
                setResult(undefined);
                setStatus(`Creating ${subject} mask in a Worker…`);
                const image = await getImage();
                signal.throwIfAborted();
                const output = general
                  ? await birefnetRunner.current!.run(image, signal)
                  : await segmentPerson(image, signal);
                if (mounted.current) {
                  setResult(output);
                  setStatus(
                    `Complete · ${output.width} × ${output.height} · ${(output.totalMs / 1000).toFixed(2)} s. Check the edges before using it.`,
                  );
                }
              })
            }
          >
            Remove {subject} background → PNG
          </Button>
          <Button
            disabled={disabled || pending}
            onClick={() => {
              if (
                confirm(
                  `Delete the ${name} cache? Images and projects will not be deleted.`,
                )
              )
                void run(async () => {
                  if (general) birefnetRunner.current?.dispose();
                  await removeModel(manifest);
                  setReady(false);
                  setResult(undefined);
                  setStatus(`${name} cache deleted.`);
                });
            }}
          >
            Delete {name} cache
          </Button>
        </>
      )}
      {pending && (
        <>
          <progress
            aria-label={`${name} progress`}
            value={ready ? undefined : progress}
            max={1}
          />
          <Button onClick={() => controller.current?.abort()}>
            Cancel {name}
          </Button>
        </>
      )}
      <p className="small" role="status" aria-label={`${name} status`}>
        {status}
      </p>
      {result && url && (
        <>
          <img
            className="selfie-result"
            src={url}
            alt={`Transparent PNG with ${subject} background removed`}
          />
          <Button
            disabled={disabled || pending}
            onClick={() => download(result.png, `sevitools-${model}.png`)}
          >
            Download transparent PNG
          </Button>
          <Button
            disabled={disabled || pending}
            onClick={() =>
              void run(async () => {
                await onApply(result.png);
              })
            }
          >
            Use PNG in project
          </Button>
        </>
      )}
      <a
        href={`${import.meta.env.BASE_URL}models/${model}/README.md`}
        target="_blank"
        rel="noreferrer"
      >
        Assets, licenses & validation limits
      </a>
    </section>
  );
}
