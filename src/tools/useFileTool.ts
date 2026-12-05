import { useEffect, useRef, useState } from "react";
import { LIMITS } from "../media/limits";
import { useFileDrop } from "../ui/useFileDrop";

export function useFileTool<Source, Result>(
  read: (file: File, signal: AbortSignal) => Promise<Source>,
  onDirtyChange: (dirty: boolean) => void,
) {
  const [source, setSource] = useState<{ file: File; data: Source }>();
  const [result, setResult] = useState<Result>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | undefined>(undefined);
  const input = useRef<HTMLInputElement>(null);
  const dirty = busy || Boolean(source);

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    onDirtyChange(dirty);
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [dirty, onDirtyChange]);

  async function run(operation: (signal: AbortSignal) => Promise<void>) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError("");
    try {
      await operation(controller.signal);
    } catch (reason) {
      if (!controller.signal.aborted)
        setError(
          reason instanceof Error
            ? reason.message
            : "Could not process this file.",
        );
    } finally {
      active.current = undefined;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function choose(file?: File) {
    if (!file || active.current) return;
    void run(async (signal) => {
      if (file.size > LIMITS.fileBytes)
        throw new Error("Choose a file smaller than 256 MiB.");
      const data = await read(file, signal);
      if (!signal.aborted) {
        setResult(undefined);
        setSource({ file, data });
      }
    });
  }

  const drop = useFileDrop(([file]) => choose(file), busy);
  return {
    source,
    result,
    busy,
    error,
    input,
    drop,
    choose,
    clearResult: () => setResult(undefined),
    process(
      operation: (
        file: File,
        data: Source,
        signal: AbortSignal,
      ) => Promise<Result>,
    ) {
      if (!source) return;
      setResult(undefined);
      void run(async (signal) => {
        const next = await operation(source.file, source.data, signal);
        if (!signal.aborted) setResult(next);
      });
    },
  };
}
