/* Build prepends CACHE and FILES. Only static assets are cached, never user media. */
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("sevitools-shell-") && k !== CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.includes("/__sevitools_export/")) {
    e.respondWith(streamExport(url));
    return;
  }
  // Static same-origin assets may carry Vary: Origin from a development/static host.
  // Navigation and module requests send different Origin headers. Bytes are identical.
  e.respondWith(
    caches
      .match(e.request, { ignoreVary: true })
      .then(
        (hit) =>
          hit ||
          fetch(e.request).catch(() =>
            e.request.mode === "navigate"
              ? caches.match("./index.html", { ignoreVary: true })
              : Response.error(),
          ),
      ),
  );
});
async function streamExport(url) {
  const name = url.pathname.split("/").pop();
  if (!/^sevitools-job-[\da-f-]+$/.test(name))
    return new Response("Not found", { status: 404 });
  let root, releaseJob;
  try {
    if (navigator.locks) {
      releaseJob = await new Promise((resolve, reject) => {
        navigator.locks
          .request(name, { ifAvailable: true }, (lock) => {
            if (!lock) {
              resolve(undefined);
              return;
            }
            return new Promise((release) => resolve(release));
          })
          .catch(reject);
      });
      if (!releaseJob)
        return new Response("Local export busy", { status: 409 });
    }
    root = await navigator.storage.getDirectory();
    const file = await (await root.getFileHandle(name)).getFile(),
      reader = file.stream().getReader();
    const clean = async () => {
      await root.removeEntry(name).catch(() => {});
      releaseJob?.();
    };
    const stream = new ReadableStream({
      async pull(controller) {
        try {
          const part = await reader.read();
          if (part.done) {
            controller.close();
            await clean();
          } else controller.enqueue(part.value);
        } catch (error) {
          controller.error(error);
          await clean();
        }
      },
      async cancel() {
        await reader.cancel();
        await clean();
      },
    });
    const download = (
      url.searchParams.get("name") || "sevitools-export"
    ).replace(/[^\w.-]/g, "_");
    return new Response(stream, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(file.size),
        "Content-Disposition": `attachment; filename="${download}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    if (root) await root.removeEntry(name).catch(() => {});
    releaseJob?.();
    return new Response("Local export unavailable", { status: 404 });
  }
}
