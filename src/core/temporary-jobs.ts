const jobName =
  /^sevitools-job-[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;
const abandonedAfter = 60 * 60 * 1000;

export async function lockTemporaryJob(name: string): Promise<() => void> {
  if (!navigator.locks) return () => {};
  return new Promise((resolve, reject) => {
    void navigator.locks
      .request(name, () => new Promise<void>((release) => resolve(release)))
      .catch(reject);
  });
}

export async function cleanTemporaryJobs() {
  // Without cross-tab locks we cannot distinguish an abandoned file from a live export.
  if (!navigator.locks) return;
  try {
    const root = await navigator.storage.getDirectory();
    for await (const [name, handle] of (
      root as FileSystemDirectoryHandle & {
        entries(): AsyncIterableIterator<[string, FileSystemHandle]>;
      }
    ).entries()) {
      if (handle.kind !== "file" || !jobName.test(name)) continue;
      await navigator.locks
        .request(name, { ifAvailable: true }, async (lock) => {
          if (!lock) return;
          const file = await (await root.getFileHandle(name)).getFile();
          // A grace period protects the encoder-to-download handoff and delayed clicks.
          if (Date.now() - file.lastModified > abandonedAfter)
            await root.removeEntry(name);
        })
        .catch(() => {});
    }
  } catch {
    // OPFS and automatic cleanup are optional; never fall back to broad deletion.
  }
}
