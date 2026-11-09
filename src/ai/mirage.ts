import { MIRAGE_CACHE, MIRAGE_FILES, MIRAGE_BYTES } from "./mirage-manifest";
import workerSource from "./mirage-worker.js?raw";
const fileURL = (file: (typeof MIRAGE_FILES)[number]) => {
  const url = new URL(file.url);
  if (url.protocol !== "https:" || url.origin !== "https://huggingface.co")
    throw new Error(`Mirage artifact ${file.name} has an untrusted origin.`);
  return url.href;
};
const aborted = () =>
  new DOMException("Mirage processing was canceled.", "AbortError");
async function verify(bytes: ArrayBuffer, file: (typeof MIRAGE_FILES)[number]) {
  if (bytes.byteLength !== file.bytes)
    throw new Error(`Size of ${file.name} does not match the pinned artifact.`);
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
  if (hash !== file.sha256)
    throw new Error(
      `Checksum for ${file.name} does not match. The cache will not be used.`,
    );
}
export async function cachedMirage() {
  if (!(await caches.has(MIRAGE_CACHE))) return false;
  const cache = await caches.open(MIRAGE_CACHE);
  for (const file of MIRAGE_FILES)
    if (!(await cache.match(fileURL(file)))) return false;
  return true;
}
export async function installMirage(
  progress: (fraction: number) => void,
  signal: AbortSignal,
) {
  const install = async () => {
    if (await cachedMirage()) return;
    const cache = await caches.open(MIRAGE_CACHE);
    let received = 0;
    try {
      for (const file of MIRAGE_FILES) {
        signal.throwIfAborted();
        const response = await fetch(fileURL(file), {
          signal,
          cache: "no-store",
          credentials: "omit",
        });
        if (!response.ok || !response.body)
          throw new Error(
            `Download of ${file.name} failed (${response.status}). Try again while online.`,
          );
        const reader = response.body.getReader(),
          buffer = new Uint8Array(file.bytes);
        let offset = 0;
        try {
          while (true) {
            const part = await reader.read();
            if (part.done) break;
            if (offset + part.value.length > buffer.length)
              throw new Error(
                `Size of ${file.name} exceeds the pinned artifact.`,
              );
            buffer.set(part.value, offset);
            offset += part.value.length;
            received += part.value.length;
            progress(received / MIRAGE_BYTES);
          }
        } finally {
          await reader.cancel().catch(() => {});
        }
        await verify(buffer.buffer.slice(0, offset), file);
        signal.throwIfAborted();
        await cache.put(
          fileURL(file),
          new Response(buffer, {
            headers: {
              "Content-Type": file.name.endsWith(".js")
                ? "text/javascript"
                : "application/octet-stream",
            },
          }),
        );
      }
    } catch (error) {
      await caches.delete(MIRAGE_CACHE);
      throw error;
    }
  };
  if (navigator.locks)
    await navigator.locks.request(MIRAGE_CACHE, { signal }, install);
  else await install();
}
export async function deleteMirage() {
  const remove = async () => {
    await caches.delete(MIRAGE_CACHE);
  };
  if (navigator.locks) await navigator.locks.request(MIRAGE_CACHE, remove);
  else await remove();
}
export interface MirageResult {
  result: {
    scene?: Record<string, unknown>;
    objects?: { name?: string; bbox?: number[]; score?: number }[];
  };
  ms: number;
  heapBytes: number;
}
export async function analyzeMirage(
  image: Blob,
  signal: AbortSignal,
): Promise<MirageResult> {
  signal.throwIfAborted();
  const cache = await caches.open(MIRAGE_CACHE),
    data: ArrayBuffer[] = [];
  for (const file of MIRAGE_FILES) {
    const response = await cache.match(fileURL(file));
    if (!response)
      throw new Error(
        "The Mirage cache is incomplete. Download it again while online.",
      );
    const bytes = await response.arrayBuffer();
    await verify(bytes, file);
    data.push(bytes);
    signal.throwIfAborted();
  }
  const url = URL.createObjectURL(
    new Blob([data[0], "\n", workerSource], { type: "text/javascript" }),
  );
  return new Promise((resolve, reject) => {
    const worker = new Worker(url);
    const clean = () => {
      clearTimeout(timeout);
      worker.terminate();
      URL.revokeObjectURL(url);
      signal.removeEventListener("abort", cancel);
    };
    const cancel = () => {
      clean();
      reject(aborted());
    };
    const timeout = setTimeout(() => {
      clean();
      reject(
        new Error(
          "Mirage inference exceeded 120 seconds. Try a smaller image.",
        ),
      );
    }, 120000);
    signal.addEventListener("abort", cancel, { once: true });
    worker.onmessage = (event) => {
      clean();
      if (event.data.error) reject(new Error(event.data.error));
      else resolve(event.data);
    };
    worker.onerror = (event) => {
      clean();
      reject(new Error(`Mirage worker failed: ${event.message}`));
    };
    worker.postMessage({ wasm: data[1], weights: data[2], image }, [
      data[1],
      data[2],
    ]);
  });
}
