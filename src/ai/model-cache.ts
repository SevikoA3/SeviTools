export interface ModelFile {
  name: string;
  url: string;
  bytes: number;
  sha256: string;
}
export interface ModelManifest {
  cache: string;
  directory: string;
  files: readonly ModelFile[];
}
const trustedOrigins = new Set([
  "https://cdn.jsdelivr.net",
  "https://huggingface.co",
  "https://storage.googleapis.com",
]);
const urlFor = (f: ModelFile) => {
  const url = new URL(f.url);
  if (url.protocol !== "https:" || !trustedOrigins.has(url.origin))
    throw Error(`Model artifact ${f.name} has an untrusted origin.`);
  return url.href;
};
const validateFiles = (m: ModelManifest) => {
  for (const file of m.files) urlFor(file);
};
async function verify(bytes: ArrayBuffer, file: ModelFile) {
  if (bytes.byteLength !== file.bytes)
    throw Error(`Size of ${file.name} does not match the pinned artifact.`);
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
  if (hash !== file.sha256)
    throw Error(
      `Checksum for ${file.name} does not match. Delete the cache and download it again.`,
    );
}
export async function hasModel(m: ModelManifest) {
  validateFiles(m);
  if (!(await caches.has(m.cache))) return false;
  const cache = await caches.open(m.cache);
  for (const f of m.files) if (!(await cache.match(urlFor(f)))) return false;
  return true;
}
export async function removeModel(m: ModelManifest) {
  const remove = async () => {
    await caches.delete(m.cache);
  };
  if (navigator.locks) await navigator.locks.request(m.cache, remove);
  else await remove();
}
export async function installModel(
  m: ModelManifest,
  progress: (value: number) => void,
  signal: AbortSignal,
) {
  validateFiles(m);
  const install = async () => {
    signal.throwIfAborted();
    if (await hasModel(m)) return;
    const cache = await caches.open(m.cache),
      total = m.files.reduce((n, f) => n + f.bytes, 0);
    let received = 0;
    try {
      for (const f of m.files) {
        signal.throwIfAborted();
        const response = await fetch(urlFor(f), {
          signal,
          credentials: "omit",
          cache: "no-store",
        });
        if (!response.ok || !response.body)
          throw Error(
            `Download of ${f.name} failed (${response.status}). Try again while online.`,
          );
        const bytes = new Uint8Array(f.bytes),
          reader = response.body.getReader();
        let offset = 0;
        try {
          while (true) {
            const part = await reader.read();
            if (part.done) break;
            if (offset + part.value.length > bytes.length)
              throw Error(`Size of ${f.name} exceeds the pinned artifact.`);
            bytes.set(part.value, offset);
            offset += part.value.length;
            received += part.value.length;
            progress(received / total);
          }
        } finally {
          await reader.cancel().catch(() => {});
        }
        await verify(bytes.buffer.slice(0, offset), f);
        signal.throwIfAborted();
        await cache.put(urlFor(f), new Response(bytes));
      }
    } catch (e) {
      await caches.delete(m.cache);
      throw e;
    }
  };
  if (navigator.locks)
    await navigator.locks.request(m.cache, { signal }, install);
  else await install();
}
export async function readModel(m: ModelManifest, signal: AbortSignal) {
  validateFiles(m);
  const read = async () => {
    signal.throwIfAborted();
    if (!(await caches.has(m.cache)))
      throw Error("The model has not been downloaded.");
    const cache = await caches.open(m.cache),
      data: ArrayBuffer[] = [];
    for (const f of m.files) {
      const response = await cache.match(urlFor(f));
      if (!response)
        throw Error(
          "The model cache is incomplete. Delete it and download the model again while online.",
        );
      const bytes = await response.arrayBuffer();
      await verify(bytes, f);
      signal.throwIfAborted();
      data.push(bytes);
    }
    return data;
  };
  return navigator.locks
    ? navigator.locks.request(m.cache, { signal }, read)
    : read();
}
