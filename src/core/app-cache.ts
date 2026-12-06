export async function clearApplicationCache() {
  for (const key of await caches.keys())
    if (key.startsWith("sevitools-shell-")) await caches.delete(key);
}
