import { useEffect, useRef, useState } from "react";
import { Button } from "./primitives";
import { hasModel, installModel, removeModel } from "../ai/model-cache";
import { GTCRN } from "../ai/gtcrn-manifest";
import {
  denoiseSpeech,
  type SpeechInput,
  type SpeechResult,
} from "../ai/gtcrn";
import { download } from "../media/download";
export default function SpeechPanel({
  disabled,
  contextKey,
  getAudio,
  onBusyChange,
  onApply,
}: {
  disabled: boolean;
  contextKey: string;
  getAudio: () => SpeechInput;
  onBusyChange: (value: boolean) => void;
  onApply?: (blob: Blob) => Promise<void>;
}) {
  const [ready, setReady] = useState(false),
    [pending, setPending] = useState(false),
    [progress, setProgress] = useState(0),
    [status, setStatus] = useState("Model not downloaded."),
    [result, setResult] = useState<SpeechResult>();
  const controller = useRef<AbortController | undefined>(undefined),
    mounted = useRef(true);
  const [audition, setAudition] = useState<string>();
  useEffect(() => {
    if (!result) {
      setAudition(undefined);
      return;
    }
    const url = URL.createObjectURL(result.wav);
    setAudition(url);
    return () => URL.revokeObjectURL(url);
  }, [result]);
  useEffect(() => {
    mounted.current = true;
    void hasModel(GTCRN)
      .then((r) => {
        if (mounted.current) setReady(r);
      })
      .catch(() => {});
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);
  useEffect(() => {
    setResult(undefined);
  }, [contextKey]);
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
              : "GTCRN failed.",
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
    <section className="mirage-panel" aria-label="Local speech denoising">
      <h3>GTCRN · speech denoising</h3>
      {onApply ? (
        <p className="small">
          The full selected audio source is processed to preserve source in/out
          coordinates. Downloads and preview playback use only the trimmed
          section, before gain/fade. Stereo is averaged to mono; runtime
          resampling to 16 kHz removes high frequencies. This is not for
          full-band music or vocal separation. Applying the result preserves
          timing, track, link, gain, mute, and fades. Model + runtime: 13.3 MB;
          memory use exceeds the download size.
        </p>
      ) : (
        <p className="small">
          Speech is downmixed to mono and resampled to 16 kHz. Download the 13.3
          MB model and runtime once, then process speech locally.
        </p>
      )}
      {!ready ? (
        <Button
          disabled={disabled || pending}
          onClick={() =>
            void run(async (signal) => {
              setProgress(0);
              setStatus("Downloading verified assets…");
              await installModel(GTCRN, setProgress, signal);
              if (mounted.current) {
                setReady(true);
                setStatus("GTCRN cache ready. Inference stays local.");
              }
            })
          }
        >
          Download GTCRN · 13.3 MB
        </Button>
      ) : (
        <>
          <Button
            disabled={disabled || pending}
            onClick={() =>
              void run(async (signal) => {
                setResult(undefined);
                setStatus("Reducing speech noise in a Worker…");
                const audio = getAudio();
                signal.throwIfAborted();
                const output = await denoiseSpeech(audio, signal);
                if (mounted.current) {
                  setResult(output);
                  setStatus(
                    `Complete · ${output.seconds.toFixed(3)} s · 16 kHz mono · ${(output.totalMs / 1000).toFixed(2)} s processing. Listen to the result before using it.`,
                  );
                }
              })
            }
          >
            {onApply ? "Denoise speech clip → WAV" : "Denoise speech"}
          </Button>
          <Button
            disabled={disabled || pending}
            onClick={() => {
              if (
                confirm(
                  "Delete the GTCRN cache? Audio and projects will not be deleted.",
                )
              )
                void run(async () => {
                  await removeModel(GTCRN);
                  setReady(false);
                  setResult(undefined);
                  setStatus("GTCRN cache deleted.");
                });
            }}
          >
            Delete GTCRN cache
          </Button>
        </>
      )}
      {pending && (
        <>
          <progress
            aria-label="GTCRN progress"
            value={ready ? undefined : progress}
            max={1}
          />
          <Button onClick={() => controller.current?.abort()}>
            Cancel GTCRN
          </Button>
        </>
      )}
      <p className="small" role="status" aria-label="GTCRN status">
        {status}
      </p>
      {result && (
        <>
          {audition && (
            <audio
              controls
              preload="metadata"
              src={audition}
              aria-label="Listen to GTCRN denoised result"
            />
          )}
          <Button
            disabled={disabled || pending}
            onClick={() => download(result.wav, "sevitools-speech-16k.wav")}
          >
            Download 16 kHz mono WAV
          </Button>
          {onApply && (
            <Button
              disabled={disabled || pending}
              onClick={() =>
                void run(async () => {
                  await onApply(result.sourceWav);
                })
              }
            >
              Use WAV in clip
            </Button>
          )}
        </>
      )}
      <a
        href={`${import.meta.env.BASE_URL}models/gtcrn/README.md`}
        target="_blank"
        rel="noreferrer"
      >
        Assets, licenses & validation limits
      </a>
    </section>
  );
}
