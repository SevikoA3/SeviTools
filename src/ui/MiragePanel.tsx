import { useEffect, useRef, useState } from "react";
import { Button } from "./primitives";
import {
  cachedMirage,
  installMirage,
  deleteMirage,
  analyzeMirage,
  type MirageResult,
} from "../ai/mirage";
import { download } from "../media/download";
export default function MiragePanel({
  getImage,
  onBusyChange,
  disabled,
  contextKey,
}: {
  getImage: () => Promise<Blob>;
  onBusyChange: (busy: boolean) => void;
  disabled: boolean;
  contextKey: string;
}) {
  const [ready, setReady] = useState(false),
    [pending, setPending] = useState(false),
    [status, setStatus] = useState("Model not downloaded."),
    [progress, setProgress] = useState(0),
    [output, setOutput] = useState<MirageResult>();
  const controller = useRef<AbortController | undefined>(undefined),
    mounted = useRef(true);
  useEffect(() => {
    setOutput(undefined);
  }, [contextKey]);
  useEffect(() => {
    mounted.current = true;
    void cachedMirage()
      .then((value) => {
        if (mounted.current) setReady(value);
      })
      .catch(() => {});
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);
  const run = async (action: (signal: AbortSignal) => Promise<void>) => {
    if (controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    setPending(true);
    onBusyChange(true);
    try {
      await action(abort.signal);
    } catch (error) {
      if (mounted.current)
        setStatus(
          error instanceof Error ? error.message : "Mirage processing failed.",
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
    <section className="mirage-panel" aria-label="Local Mirage">
      <h3>Mirage · image/frame description</h3>
      <p className="small">
        Local AI. Results may be wrong and are expected in English. No uploads.
        Model + runtime: 22.9 MB; memory use exceeds the download size.
      </p>
      {!ready ? (
        <Button
          disabled={disabled || pending}
          onClick={() =>
            void run(async (signal) => {
              setStatus("Downloading verified assets…");
              setProgress(0);
              await installMirage(setProgress, signal);
              if (mounted.current) {
                setReady(true);
                setStatus("Mirage cache ready. Inference stays local.");
              }
            })
          }
        >
          Download Mirage · 22.9 MB
        </Button>
      ) : (
        <>
          <Button
            disabled={disabled || pending}
            onClick={() =>
              void run(async (signal) => {
                setOutput(undefined);
                setStatus("Running Mirage inference in a Worker…");
                const image = await getImage();
                signal.throwIfAborted();
                const result = await analyzeMirage(image, signal);
                if (mounted.current) {
                  setOutput(result);
                  setStatus(
                    `Complete · ${(result.ms / 1000).toFixed(2)} s · WASM heap ${(result.heapBytes / 1048576).toFixed(1)} MiB, not the browser's total peak.`,
                  );
                }
              })
            }
          >
            Analyze image / frame
          </Button>
          <Button
            disabled={disabled || pending}
            onClick={() => {
              if (
                confirm(
                  "Delete the Mirage model cache? Images and projects will not be deleted.",
                )
              )
                void run(async () => {
                  await deleteMirage();
                  setReady(false);
                  setOutput(undefined);
                  setStatus("Mirage cache deleted.");
                });
            }}
          >
            Delete Mirage cache
          </Button>
        </>
      )}
      {pending && (
        <>
          <progress
            aria-label="Mirage download progress"
            value={ready ? undefined : progress}
            max={1}
          />
          <Button onClick={() => controller.current?.abort()}>
            Cancel Mirage
          </Button>
        </>
      )}
      <p role="status" aria-label="Mirage status" className="small">
        {status}
      </p>
      {output && (
        <>
          <pre aria-label="Mirage JSON result" tabIndex={0}>
            {JSON.stringify(output.result, null, 2)}
          </pre>
          <Button
            onClick={() =>
              download(
                new Blob([JSON.stringify(output.result, null, 2)], {
                  type: "application/json",
                }),
                "sevitools-mirage.json",
              )
            }
          >
            Download JSON result
          </Button>
        </>
      )}
      <a
        href={`${import.meta.env.BASE_URL}models/mirage/README.md`}
        target="_blank"
        rel="noreferrer"
      >
        Assets, licenses & validation limits
      </a>
    </section>
  );
}
